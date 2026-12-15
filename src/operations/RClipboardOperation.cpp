/**
 * Copyright (c) 2011-2018 by Andrew Mustun. All rights reserved.
 * 
 * This file is part of the QCAD project.
 *
 * QCAD is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * QCAD is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with QCAD.
 */
#include "RTextStyle.h"
#include "RMath.h"
#include "RTextBasedEntity.h"
#include <QSet>

#include "RAttributeDefinitionEntity.h"
#include "RAttributeEntity.h"
#include "RBlock.h"
#include "RBlockReferenceEntity.h"
#include "RClipboardOperation.h"
#include "RDocument.h"
#include "RLayer.h"
#include "RS.h"
#include "RSettings.h"
#include "RStorage.h"
#include "RUnit.h"


RClipboardOperation::RClipboardOperation() :
    overwriteTextStyles(false),
    previewRunning(false),
    copyEmptyBlocks(false),
    copyAllLayers(false),
    keepSelection(false),
    blockOwnership(false),
    customEntityType(RS::EntityUnknown),
    createBlockReference(true),
    useExistingBlock(false) {
}

void RClipboardOperation::copy(RDocument& src, RDocument& dest,
        const RVector& offset,
        double scale,
        double rotation,
        const RVector& center,
        bool flipHorizontal,
        bool flipVertical,
        bool toCurrentLayer,
        bool toCurrentBlock,
        bool overwriteLayers,
        bool overwriteBlocks,
        const QString& blockName,
        const QString& layerName,
        RTransaction& transaction,
        bool selectionOnly, bool clear,
        bool toModelSpaceBlock,
        bool preview,
        const RQMapQStringQString& attributes,
        const RQMapQStringQString& properties,
        const RQMapQStringQString& blockProperties) {

    bool overwriteLinetypes = false;

    previewRunning = preview;

    double unitScale;
    if (src.getUnit()==RS::None) {
        unitScale = 1.0;
    }
    else {
        unitScale = RUnit::convert(1.0, src.getUnit(), dest.getUnit());
    }

    if (clear) {
        dest.clear();
    }

    QSet<REntity::Id> entityIdsSet;
    if (selectionOnly) {
        entityIdsSet = src.querySelectedEntities();
    }
    else {
        entityIdsSet = src.queryAllEntities();
    }
    QList<REntity::Id> entityIdsList = src.getStorage().orderBackToFront(entityIdsSet);

    // Non-const offset. reset to 0/0/0 if copying to block
    //    (offset implemented as block reference offset).
    RVector off = offset;

    bool hasBlock = false;

    QSet<REntity::Id> attributeIds;

    // this part is used to insert ('paste') blocks from the part library
    // as new blocks. this is only used if the library item document does NOT
    // contain a block with the same name as the file name.
    QSharedPointer<RBlockReferenceEntity> refp;
    if (!blockName.isNull()) {
        QSharedPointer<RBlock> block;
        hasBlock = dest.hasBlock(blockName);

        // block does not exist in dest - or -
        // block exists in dest and must be overwritten:
        if (!hasBlock || overwriteBlocks) {
            if (hasBlock && useExistingBlock) {
                // use existing block in dest as template for new block (keep block parameters such as XRef file name):
                block = dest.queryBlock(blockName);
            }
            else {
                block = QSharedPointer<RBlock> (new RBlock(&dest, blockName, RVector(0, 0, 0)));
            }
            block->setCustomProperties(blockProperties);
            if (blockOwnership) {
                block->setOwnedByReference(true);
            }
            if (hasBlock && useExistingBlock) {
                // when using existing block, we only update it instead of actually overwriting it:
                transaction.addObject(block);
            }
            else {
                transaction.overwriteBlock(block);
            }
        }

        // block exists and must not be overwritten:
        else {
            block = dest.queryBlock(blockName);
        }

        Q_ASSERT(!block.isNull());

        if (createBlockReference) {
            // create new block reference that references new, overwritten or existing block
            // (insert later, when block is complete, so we have bounding box for spatial index):
            //RBlockReferenceEntity* ref = new RBlockReferenceEntity(&dest,
            RBlockReferenceData data(block->getId(), RVector(0,0,0), RVector(1.0, 1.0, 1.0), 0.0);
            RBlockReferenceEntity* ref = createBlockReferenceEntity(dest, customEntityType, data);
            refp = QSharedPointer<RBlockReferenceEntity>(ref);
            refp->setBlockId(dest.getCurrentBlockId());
            off = RVector(0, 0, 0);
            if (flipHorizontal) {
                refp->flipHorizontal();
            }
            if (flipVertical) {
                refp->flipVertical();
            }
            //ref->scale(scale * unitScale);
            refp->scale(scale);
            refp->rotate(rotation, center);
            refp->move(offset);

            refp->setCustomProperties(properties);

            // create attribute for each attribute definition in block with
            // invalid parent ID (fixed later, when block reference ID is known):
            QSet<REntity::Id> ids = src.queryAllEntities();
            QSet<REntity::Id>::iterator it;
            for (it=ids.begin(); it!=ids.end(); it++) {
                REntity::Id id = *it;
                QSharedPointer<RAttributeDefinitionEntity> attDef =
                    src.queryEntity(id).dynamicCast<RAttributeDefinitionEntity>();
                if (attDef.isNull()) {
                    continue;
                }

                RAttributeDefinitionData ad = attDef->getData();
                ad.setDocument(&dest);
                ad.setBlockId(RBlock::INVALID_ID);
                QSharedPointer<RAttributeEntity> att(
                    new RAttributeEntity(
                        &dest,
                        RAttributeData(ad, REntity::INVALID_ID, attDef->getTag())
                    )
                );
                att->scale(unitScale);
                att->setInvisible(attDef->isInvisible());
                refp->applyTransformationTo(*att);

                // assign values to attributes:
                QString tag = att->getTag();
                if (attributes.contains(tag)) {
                    att->setText(attributes[tag]);
                }

                // make sure the attribute has the correct layer ID of the
                // corresponding layer in dest:
                QSharedPointer<RLayer> destLayer = copyEntityLayer(*attDef, src, dest, overwriteLayers, transaction);
                att->setLayerId(destLayer->getId());

                QSharedPointer<RLinetype> destLinetype = copyEntityLinetype(*attDef, src, dest, overwriteLinetypes, transaction);
                att->setLinetypeId(destLinetype->getId());

                copyEntityTextStyle(*att, src, dest, transaction);

                transaction.addObject(att, false);
                attributeIds.insert(att->getId());
            }
        }

        scale = 1.0;
        rotation = 0.0;
        flipHorizontal = false;
        flipVertical = false;
        toCurrentLayer = false;
        //toCurrentBlock = false;
    }


    // copy entities from src to dest:
    //     if the block existed already in dest and is not overwritten,
    //     there's nothing to do here:
    if (!hasBlock || overwriteBlocks || preview) {
        copiedLayers.clear();
        copiedLinetypes.clear();
        copiedTextStyles.clear();
        copiedBlocks.clear();

        int counter = 0;
        QList<REntity::Id>::iterator it;
        for (it=entityIdsList.begin(); it!=entityIdsList.end(); ++it) {
            if (preview && ++counter>RSettings::getPreviewEntities()) {
                break;
            }

            QSharedPointer<REntity> entity = src.queryEntityDirect(*it);
            if (entity.isNull() || entity->isUndone()) {
                continue;
            }

            copyEntity(
                        *entity.data(),
                        src, dest,
                        off, scale, unitScale, rotation, center,
                        flipHorizontal, flipVertical,
                        toCurrentLayer, toCurrentBlock,
                        overwriteLayers, overwriteBlocks,
                        blockName,
                        layerName,
                        transaction,
                        toModelSpaceBlock,      // to model space: true for copy
                                                // (allow copy from inside any block definition),
                                                // false for paste
                        attributes
                        );
        }
    }

    // only overwrite layers:
    else if (overwriteLayers) {
        copiedLayers.clear();

        int counter = 0;
        QList<REntity::Id>::iterator it;
        for (it=entityIdsList.begin(); it!=entityIdsList.end(); ++it) {
            if (preview && ++counter>RSettings::getPreviewEntities()) {
                break;
            }

            QSharedPointer<REntity> entity = src.queryEntityDirect(*it);
            if (entity.isNull() || entity->isUndone()) {
                continue;
            }


            copyEntityLayer(
                        *entity.data(),
                        src, dest,
                        overwriteLayers,
                        transaction
                        );
        }
    }

    // copy all (even empty or unused) layers:
    if (copyAllLayers && !preview) {
        QSet<RLayer::Id> layerIds = src.queryAllLayers();
        QSet<RLayer::Id>::iterator it;

        for (it=layerIds.begin(); it!=layerIds.end(); ++it) {
            RLayer::Id layerId = *it;

           // QList<REntity::Id> blockEntityIds = src.queryBlockEntities(layerId).toList();

            //if (blockEntityIds.isEmpty()) {
                //copyBlock(blockId, src, dest, overwriteBlocks, toCurrentBlock, blockName, transaction);
                //copyBlock(layerId, src, dest, false, false, blockName, transaction);
            //}
            copyLayer(layerId, src, dest, overwriteLayers, transaction);
        }
    }

    // copy all (even empty or unused) blocks:
    if (copyEmptyBlocks && !preview) {
        QSet<RBlock::Id> blockIds = src.queryAllBlocks();
        QSet<RBlock::Id>::iterator it;

        // copy empty blocks first (these do not reference other blocks):
        for (it=blockIds.begin(); it!=blockIds.end(); ++it) {
            RBlock::Id blockId = *it;

            if (blockId==src.getModelSpaceBlockId()) {
                // do not copy model space block (again):
                continue;
            }

            QList<REntity::Id> blockEntityIds = RS::toList(src.queryBlockEntities(blockId));

            if (blockEntityIds.isEmpty()) {
                //copyBlock(blockId, src, dest, overwriteBlocks, toCurrentBlock, blockName, transaction);
                copyBlock(blockId, src, dest, false, false, blockName, transaction);
            }
        }

        // copy non-empty, but possibly unreferenced blocks:
        // these might reference each other, referenced blocks are coped when encountered:
        for (it=blockIds.begin(); it!=blockIds.end(); ++it) {
            RBlock::Id blockId = *it;

            if (blockId==src.getModelSpaceBlockId()) {
                // do not copy model space block (again):
                continue;
            }

            QList<REntity::Id> blockEntityIds = RS::toList(src.queryBlockEntities(blockId));

            if (!blockEntityIds.isEmpty()) {
                bool first = true;
                QList<REntity::Id>::iterator it2;
                for (it2=blockEntityIds.begin(); it2!=blockEntityIds.end(); ++it2) {
                    QSharedPointer<REntity> entity = src.queryEntityDirect(*it2);
                    if (entity.isNull() || entity->isUndone()) {
                        continue;
                    }

                    copyEntity(
                                *entity.data(),
                                src, dest,
                                RVector::nullVector,
                                1.0,          // scale from user options not applied to block contents
                                // but to block reference
                                unitScale,
                                0.0,
                                RVector(0,0),
                                false, false, // no flips
                                false, false, // keep original block and layer
                                false/*overwriteLayers*/, first && overwriteBlocks,
                                QString(),
                                QString(),
                                transaction,
                                false,         // not to model space but actual block
                                attributes
                                );

                    first = false;
                }
            }
        }
    }

    // copying of entire block complete, insert block reference now since
    // we now have the bounding box for the spatial index:
    if (!refp.isNull()) {
        bool useCurrentAttributes = true;
        if (!layerName.isEmpty()) {
            useCurrentAttributes = false;
            refp->setLayerId(dest.getLayerId(layerName));
        }
        transaction.addObject(refp, useCurrentAttributes);

        // fix parent ID of attributes created by the new inserted block:
        REntity::Id refId = refp->getId();
        //QSet<REntity::Id> ids = dest.queryAllEntities();
        QSet<REntity::Id>::iterator it;
        for (it=attributeIds.begin(); it!=attributeIds.end(); it++) {
            REntity::Id id = *it;
            QSharedPointer<RAttributeEntity> e =
                dest.queryEntityDirect(id).dynamicCast<RAttributeEntity>();
            if (e.isNull()) {
                continue;
            }

            if (e->getParentId()==REntity::INVALID_ID) {
                dest.getStorage().setEntityParentId(*e, refId);
            }
        }
    }

    transaction.endCycle();
}



/**
 * Adds the given entity (and its layer(s) and block reference(s)) to the
 * given document.
 *
 * \param blockName Name of an existing block in dest
 */
void RClipboardOperation::copyEntity(
        REntity& entity,
        RDocument& src, RDocument& dest,
        const RVector& offset,
        double scale,
        double unitScale,
        double rotation,
        const RVector& center,
        bool flipHorizontal,
        bool flipVertical,
        bool toCurrentLayer,
        bool toCurrentBlock,
        bool overwriteLayers,
        bool overwriteBlocks,
        const QString& blockName,
        const QString& layerName,
        RTransaction& transaction,
        bool toModelSpaceBlock,
        const RQMapQStringQString& attributes) {

    bool overwriteLinetypes = false;

    QSharedPointer<RLayer> destLayer;
    if (!layerName.isEmpty()) {
        // to given, fixed layer:
        destLayer = dest.queryLayer(layerName);
    }
    if (destLayer.isNull() && !toCurrentLayer) {
        // copy layer:
        destLayer = copyEntityLayer(entity, src, dest, overwriteLayers, transaction);
    }
    QSharedPointer<RLinetype> destLinetype = copyEntityLinetype(entity, src, dest, overwriteLinetypes, transaction);

    // add block the entity belongs to, if the block exists it is overwritten
    // if 'overwriteBlocks' is true:
    QSharedPointer<RBlock> destBlock = copyEntityBlock(entity, src, dest, overwriteBlocks, toCurrentBlock, blockName, transaction);

    Q_ASSERT(destBlock->getId()!=RBlock::INVALID_ID);

    if (entity.getCustomBoolProperty("QCAD", "Ignore", false)==true) {
        return;
    }

    // entity is a block reference:
    // add entities of the block the block reference refers to (the block
    // definition is then added automatically):
    // if block contents has already been copied, do nothing
    RBlockReferenceEntity* blockRef = dynamic_cast<RBlockReferenceEntity*>(&entity);
    if (blockRef!=NULL && !copiedBlockContents.contains(blockRef->getReferencedBlockId())) {
        QSharedPointer<RBlock> refBlock = src.queryBlock(blockRef->getReferencedBlockId());
        if (refBlock.isNull()) {
            qWarning("RClipboardOperation::copyToDocument: "
                "entity references a NULL block.");
            return;
        }

        // make sure the top level block ref uses the top draw order,
        // when pasting from a part library document which contains
        // a block reference:
        if (blockRef->getBlockId()==src.getModelSpaceBlockId() && !toModelSpaceBlock) {
            blockRef->setDrawOrder(REntityData::getDefaultDrawOrder());
        }

        copiedBlockContents.insert(blockRef->getReferencedBlockId());

        // TODO: don't do this twice:
        //qDebug() << "RClipboardOperation::copyToDocument: copying block: " << refBlock->getName();
        // if block exists in dest, it has already been copied or was
        // already there and needs to be overwritten:
        QSharedPointer<RBlock> refBlockDest = dest.queryBlock(refBlock->getName());
        if (refBlockDest.isNull() || overwriteBlocks) {

            // copy block from src to dest:
            QSet<REntity::Id> ids = src.queryBlockEntities(refBlock->getId());
            bool first = true;
            QSet<REntity::Id>::iterator it;
            for (it=ids.begin(); it!=ids.end(); ++it) {
                QSharedPointer<REntity> e = src.queryEntityDirect(*it);
                if (e.isNull()) {
                    continue;
                }

                copyEntity(
                    *e.data(),
                    src, dest,
                    RVector::nullVector,
                    1.0,          // scale from user options not applied to block contents 
                                  // but to block reference
                    unitScale, 
                    0.0,
                    RVector(0,0),
                    false, false, // no flips
                    false, false, // keep original block and layer
                    overwriteLayers, first && overwriteBlocks,
                    QString(),
                    QString(),
                    transaction,
                    false,         // not to model space but actual block
                    attributes
                );
                first = false;
            }
        }
    }

    // add entity self:
    QSharedPointer<REntity> destEntity = entity.cloneToEntity();
    //dest.getStorage().setObjectId(*destEntity.data(), RObject::INVALID_ID);
    dest.getStorage().setObjectHandle(*destEntity.data(), RObject::INVALID_HANDLE);

    if (!keepSelection) {
        destEntity->setSelected(false);
    }

    // apply attribute values:
    // create attribute for each attribute definition in block with
    // invalid parent ID (fixed later, when block reference ID is known):
    QSharedPointer<RAttributeEntity> att = destEntity.dynamicCast<RAttributeEntity>();
    if (!att.isNull()) {
        // assign values to attributes:
        QString tag = att->getTag();
        if (attributes.contains(tag)) {
            att->setText(attributes[tag]);
        }
    }

    // apply transformations:
    if (flipHorizontal) {
        destEntity->flipHorizontal();
    }
    if (flipVertical) {
        destEntity->flipVertical();
    }
    if (blockRef!=NULL) {
        // don't scale block ref by unit scale,
        // block contents is scaled by unit scale:
        destEntity->scale(scale);

        // scale block ref position by unit scale:
        QSharedPointer<RBlockReferenceEntity> destBlockRef = destEntity.dynamicCast<RBlockReferenceEntity>();
        if (!destBlockRef.isNull()) {
            destBlockRef->setPosition(destBlockRef->getPosition() * unitScale);
        }

        //destEntity->move(-blockRef->getPosition());
        //destEntity->move(blockRef->getPosition() * unitScale);
    }
    else {
        destEntity->scale(scale * unitScale);
    }
    destEntity->rotate(rotation, center);
    destEntity->move(offset);

    destEntity->setDocument(&dest);
    if (toCurrentLayer) {
        // paste to current layer:
        QSharedPointer<RLayer> currentLayer = dest.queryCurrentLayer();
        Q_ASSERT(!currentLayer.isNull());
        if (currentLayer->isLocked() || currentLayer->isOffOrFrozen()) {
            qWarning("RClipboardOperation::copyToDocument: current layer is locked, off or frozen");
            transaction.fail();
            return;
        }
        destEntity->setLayerId(dest.getCurrentLayerId());
    }
    else {
        // paste to original layer:
        Q_ASSERT(!destLayer.isNull());
        destEntity->setLayerId(destLayer->getId());
    }

    destEntity->setLinetypeId(destLinetype->getId());

    // text styles travel with text entities by name, custom texts stay custom:
    QSharedPointer<RTextBasedEntity> destText = destEntity.dynamicCast<RTextBasedEntity>();
    if (!destText.isNull()) {
        copyEntityTextStyle(*destText, src, dest, transaction);
    }

    if (toModelSpaceBlock) {
        // copy to clipboard (always copy to model space block of clipboard):
        destEntity->setBlockId(dest.getModelSpaceBlockId());
    }
    else {
        destEntity->setBlockId(destBlock->getId());
    }

    // correct referenced block id of pasted block reference:
    QSharedPointer<RBlockReferenceEntity> destBlockRef =
        destEntity.dynamicCast<RBlockReferenceEntity>();
    if (!destBlockRef.isNull() && blockRef!=NULL) {
        QString bn = src.getBlockName(blockRef->getReferencedBlockId());

        // add block name prefix for block in XRef:
        if (!blockNamePrefix.isEmpty()) {
            bn = blockNamePrefix + bn;
        }

        RBlock::Id blockId = dest.getBlockId(bn);
        destBlockRef->setReferencedBlockId(blockId);
//        qDebug() << "not yet updated block ref: " << *destBlockRef;
//        destBlockRef->update();
//        qDebug() << "updated block ref: " << *destBlockRef;
    }

    transaction.addObject(destEntity, false, true);
}

/**
 * \return True if the two text styles define the same values (the name is
 * not compared).
 */
static bool sameTextStyleValues(const RTextStyle& a, const RTextStyle& b) {
    return a.getFontName().compare(b.getFontName(), Qt::CaseInsensitive)==0 &&
        a.getFontFile()==b.getFontFile() &&
        a.getBigFontFile()==b.getBigFontFile() &&
        a.isBold()==b.isBold() &&
        a.isItalic()==b.isItalic() &&
        RMath::fuzzyCompare(a.getWidthFactor(), b.getWidthFactor()) &&
        a.hasFixedTextHeight()==b.hasFixedTextHeight() &&
        RMath::fuzzyCompare(a.getTextHeight(), b.getTextHeight()) &&
        RMath::fuzzyCompare(a.getObliqueAngle(), b.getObliqueAngle()) &&
        a.isBackward()==b.isBackward() &&
        a.isUpsideDown()==b.isUpsideDown() &&
        a.isVertical()==b.isVertical();
}

/**
 * Sets the text style of the given copied text entity to the corresponding
 * text style of dest (see copyTextStyle). If dest has a text style of the
 * same name with other values which is not overwritten, the text takes on
 * the values of the text style of dest, so that a text never refers to a
 * style it does not match.
 */
void RClipboardOperation::copyEntityTextStyle(
        RTextBasedEntity& destText,
        RDocument& src, RDocument& dest,
        RTransaction& transaction) {

    RObject::Id srcId = destText.getTextStyleId();
    RObject::Id destId = copyTextStyle(srcId, src, dest, transaction);
    destText.setTextStyleId(destId);

    if (destId==RObject::INVALID_ID || &src==&dest) {
        return;
    }
    if (overwriteTextStyles) {
        // style of dest has the values of the style of src
        // (or will have, for previews):
        return;
    }

    QSharedPointer<RTextStyle> srcStyle = src.queryTextStyleDirect(srcId);
    QSharedPointer<RTextStyle> destStyle = dest.queryTextStyleDirect(destId);
    if (srcStyle.isNull() || destStyle.isNull()) {
        return;
    }
    if (!sameTextStyleValues(*srcStyle, *destStyle)) {
        destText.applyTextStyle(*destStyle);
    }
}

/**
 * Copies the text style with the given ID from src to dest if dest has no
 * text style with the same name.
 *
 * If dest has a text style of the same name and text styles are
 * overwritten (see setOverwriteTextStyles), the text style of dest gets
 * the values of the text style of src and the existing texts of dest that
 * use it are updated. Otherwise the existing text style of dest is used
 * unchanged.
 *
 * \return ID of the text style in dest or RObject::INVALID_ID for custom
 * texts (no text style).
 */
RObject::Id RClipboardOperation::copyTextStyle(
        RObject::Id textStyleId,
        RDocument& src, RDocument& dest,
        RTransaction& transaction) {

    if (textStyleId==RObject::INVALID_ID) {
        return RObject::INVALID_ID;
    }

    QSharedPointer<RTextStyle> srcStyle = src.queryTextStyleDirect(textStyleId);
    if (srcStyle.isNull() || srcStyle->isUndone()) {
        return RObject::INVALID_ID;
    }

    QString key = srcStyle->getName().toLower();
    if (copiedTextStyles.contains(key)) {
        return copiedTextStyles.value(key);
    }

    RObject::Id ret = dest.getTextStyleId(srcStyle->getName());
    if (ret==RObject::INVALID_ID) {
        QSharedPointer<RTextStyle> destStyle = srcStyle->cloneToTextStyle();
        destStyle->setDocument(&dest);
        dest.getStorage().setObjectId(*destStyle.data(), RObject::INVALID_ID);
        dest.getStorage().setObjectHandle(*destStyle.data(), RObject::INVALID_HANDLE);
        transaction.addObject(destStyle);
        ret = destStyle->getId();
    }
    else if (overwriteTextStyles && !previewRunning && &src!=&dest) {
        QSharedPointer<RTextStyle> oldStyle = dest.queryTextStyle(ret);
        if (!oldStyle.isNull() && !sameTextStyleValues(*srcStyle, *oldStyle)) {
            // existing style of dest gets the values of the style of src:
            QSharedPointer<RTextStyle> destStyle = srcStyle->cloneToTextStyle();
            destStyle->setDocument(&dest);
            dest.getStorage().setObjectId(*destStyle.data(), oldStyle->getId());
            dest.getStorage().setObjectHandle(*destStyle.data(), oldStyle->getHandle());
            if (destStyle->getName()!=oldStyle->getName() && !destStyle->isStandard()) {
                destStyle->setName(oldStyle->getName());
            }

            // existing texts of dest follow their style:
            QSet<RObject::Id> ids = dest.queryTextStyleEntities(ret);
            QSet<RObject::Id>::iterator it;
            for (it=ids.begin(); it!=ids.end(); ++it) {
                QSharedPointer<REntity> entity = dest.queryEntity(*it);
                QSharedPointer<RTextBasedEntity> text = entity.dynamicCast<RTextBasedEntity>();
                if (text.isNull()) {
                    continue;
                }
                text->applyTextStyle(*destStyle);
                transaction.addObject(text, false);
            }

            transaction.addObject(destStyle);
        }
    }

    copiedTextStyles.insert(key, ret);
    return ret;
}

QSharedPointer<RBlock> RClipboardOperation::copyEntityBlock(
    REntity& entity,
    RDocument& src,
    RDocument& dest,
    bool overwriteBlocks,
    bool toCurrentBlock,
    const QString& blockName,
    RTransaction& transaction) {

    return copyBlock(entity.getBlockId(), src, dest, overwriteBlocks, toCurrentBlock, blockName, transaction);
}

QSharedPointer<RBlock> RClipboardOperation::copyBlock(
    RBlock::Id blockId,
    RDocument& src,
    RDocument& dest,
    bool overwriteBlocks,
    bool toCurrentBlock,
    const QString& blockName,
    RTransaction& transaction) {

    QSharedPointer<RBlock> srcBlock = src.queryBlock(blockId);
    if (srcBlock.isNull()) {
        qWarning("RClipboardOperation::copyEntityBlock: "
            "block of entity is NULL.");
        return QSharedPointer<RBlock>();
    }
    QString srcBlockName = srcBlock->getName();

    // add block name prefix for block in XRef:
    if (!blockNamePrefix.isEmpty()) {
        srcBlockName = blockNamePrefix + srcBlockName;
    }

    QSharedPointer<RBlock> destBlock;
    if (copiedBlocks.contains(srcBlockName)) {
        // block was already copied and was added to cache:
        destBlock = copiedBlocks.value(srcBlockName);
    }
    else {
        // copy block:
        QString destBlockName;
        if (!blockName.isNull()) {
            destBlockName = blockName;
        }
        else {
            if (toCurrentBlock) {
                destBlockName = dest.getBlockName(dest.getCurrentBlockId());
            }
            else {
                destBlockName = srcBlock->getName();

                // add block name prefix for block in XRef:
                if (!blockNamePrefix.isEmpty()) {
                    destBlockName = blockNamePrefix + destBlockName;
                }
            }
        }
        if (!dest.hasBlock(destBlockName) || (overwriteBlocks && blockName.isNull())) {
            destBlock = srcBlock->cloneToBlock();
            dest.getStorage().setObjectId(*destBlock.data(), RObject::INVALID_ID);
            dest.getStorage().setObjectHandle(*destBlock.data(), RObject::INVALID_HANDLE);
            destBlock->setDocument(&dest);

            // rename block for XRef:
            if (!blockNamePrefix.isEmpty()) {
                destBlock->setName(destBlockName);
            }

            // make XRef path absolute for copied block as we don't know the destination (might be clipboard which has no base path):
            if (destBlock->isXRef()) {
                destBlock->setXRefFileName(srcBlock->getFullXRefFilePath());
            }

            if (dest.hasBlock(destBlockName)) {
                if (!transaction.overwriteBlock(destBlock)) {
                    destBlock = dest.queryBlock(destBlockName);
                }
            }
            else {
                transaction.addObject(destBlock);
            }
        } else {
            destBlock = dest.queryBlock(destBlockName);
        }

        copiedBlocks.insert(srcBlockName, destBlock);
    }

    return destBlock;
}

QSharedPointer<RLayer> RClipboardOperation::copyEntityLayer(
    REntity& entity,
    RDocument& src, RDocument& dest,
    bool overwriteLayers,
    RTransaction& transaction) {

    return copyLayer(entity.getLayerId(), src, dest, overwriteLayers, transaction);
}

QSharedPointer<RLayer> RClipboardOperation::copyLayer(
        RLayer::Id layerId,
        RDocument& src, RDocument& dest,
        bool overwriteLayers,
        RTransaction& transaction) {

    // copy parent layers:
    QString layerName = src.getLayerName(layerId);

    // apply layer name prefix (for XRefs):
    if (!layerNamePrefix.isEmpty()) {
        layerName = layerNamePrefix + layerName;
    }

    if (layerName.contains(" ... ")) {
        QStringList l = layerName.split(" ... ");
        l.removeLast();
        while (!l.isEmpty()) {
            QString parentLayerName = l.join(" ... ");
            QSharedPointer<RLayer> parentLayer = src.queryLayer(parentLayerName);
            if (!parentLayer.isNull()) {
                copyLayer(parentLayer->getId(), src, dest, overwriteLayers, transaction);
            }
            else {
                qWarning() << "parent layer of layer '" << layerName << "' not found: " << parentLayerName;
            }
            l.removeLast();
        }
    }

    bool overwriteLinetypes = false;

    // add layer the entity is on, if the layer exists it is overwritten
    // if overwriteLayers is true:
    QSharedPointer<RLayer> srcLayer = src.queryLayer(layerId);
    if (srcLayer.isNull()) {
        qWarning("RClipboardOperation::copyLayer: "
                 "layer is NULL.");
        return QSharedPointer<RLayer>();
    }

    // TODO: line type prefix for XRef:
    QSharedPointer<RLinetype> destLinetype = copyLinetype(srcLayer->getLinetypeId(), src, dest, overwriteLinetypes, transaction);

    QString destLayerName = srcLayer->getName();

    // apply layer name prefix (for XRefs):
    if (!layerNamePrefix.isEmpty()) {
        destLayerName = layerNamePrefix + destLayerName;
    }

    QSharedPointer<RLayer> destLayer;
    if (copiedLayers.contains(destLayerName)) {
        // layer was already copied:
        destLayer = copiedLayers.value(destLayerName);
        Q_ASSERT(!destLayer.isNull());
    }
    else {
        // copy layer to dest:
        if (!dest.hasLayer(destLayerName) || overwriteLayers) {
            destLayer = srcLayer->cloneToLayer();
            if (!layerNamePrefix.isEmpty()) {
                // apply layer name override for XRefs:
                destLayer->setName(destLayerName);
            }
            destLayer->setDocument(&dest);
            if (destLayer->getDocument()!=srcLayer->getDocument()) {
                dest.getStorage().setObjectId(*destLayer.data(), RObject::INVALID_ID);
                dest.getStorage().setObjectHandle(*destLayer.data(), RObject::INVALID_HANDLE);
            }
            transaction.addObject(destLayer);
        }
        else {
            destLayer = dest.queryLayer(destLayerName);
            Q_ASSERT(!destLayer.isNull());
        }

        copiedLayers.insert(destLayerName, destLayer);
    }

    if (!destLinetype.isNull()) {
        destLayer->setLinetypeId(destLinetype->getId());
    }

    return destLayer;
}

QSharedPointer<RLinetype> RClipboardOperation::copyEntityLinetype(
        REntity& entity,
        RDocument& src, RDocument& dest,
        bool overwriteLinetypes,
        RTransaction& transaction) {

    return copyLinetype(entity.getLinetypeId(), src, dest, overwriteLinetypes, transaction);
}

QSharedPointer<RLinetype> RClipboardOperation::copyLinetype(
        RLinetype::Id linetypeId,
        RDocument& src, RDocument& dest,
        bool overwriteLinetypes,
        RTransaction& transaction) {

    // add linetype of entity, if the linetype exists it is overwritten
    // if overwriteLinetypes is true:
    QSharedPointer<RLinetype> srcLinetype = src.queryLinetype(linetypeId);
    if (srcLinetype.isNull()) {
        qWarning("RClipboardOperation::copyLinetype: "
                 "linetype is NULL.");
        return QSharedPointer<RLinetype>();
    }
    QString srcLinetypeName = srcLinetype->getName().toLower();
    QSharedPointer<RLinetype> destLinetype;
    if (copiedLinetypes.contains(srcLinetypeName)) {
        destLinetype = copiedLinetypes.value(srcLinetypeName);
        Q_ASSERT(!destLinetype.isNull());
    }
    else {
        if (!dest.hasLinetype(srcLinetypeName) || overwriteLinetypes) {
            destLinetype = srcLinetype->cloneToLinetype();
            destLinetype->setDocument(&dest);
            if (destLinetype->getDocument()!=srcLinetype->getDocument()) {
                dest.getStorage().setObjectId(*destLinetype.data(), RObject::INVALID_ID);
                dest.getStorage().setObjectHandle(*destLinetype.data(), RObject::INVALID_HANDLE);
            }
            transaction.addObject(destLinetype);
        }
        else {
            destLinetype = dest.queryLinetype(srcLinetypeName);
            Q_ASSERT(!destLinetype.isNull());
        }

        copiedLinetypes.insert(srcLinetypeName, destLinetype);
    }

    return destLinetype;
}

RBlockReferenceEntity* RClipboardOperation::createBlockReferenceEntity(RDocument& doc, RS::EntityType customEntityType, const RBlockReferenceData& data) {
    return new RBlockReferenceEntity(&doc, data);
}
