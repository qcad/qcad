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
#include "RTextBasedEntity.h"
#include "RExporter.h"
#include "RDocument.h"
#include "RTextStyle.h"
#include "RPluginLoader.h"

#include <QFileInfo>

RPropertyTypeId RTextBasedEntity::PropertyCustom;
RPropertyTypeId RTextBasedEntity::PropertyHandle;
RPropertyTypeId RTextBasedEntity::PropertyType;
RPropertyTypeId RTextBasedEntity::PropertyBlock;
RPropertyTypeId RTextBasedEntity::PropertyLayer;
RPropertyTypeId RTextBasedEntity::PropertyLinetype;
RPropertyTypeId RTextBasedEntity::PropertyLinetypeScale;
RPropertyTypeId RTextBasedEntity::PropertyLineweight;
RPropertyTypeId RTextBasedEntity::PropertyColor;
RPropertyTypeId RTextBasedEntity::PropertyDisplayedColor;
RPropertyTypeId RTextBasedEntity::PropertyDrawOrder;

RPropertyTypeId RTextBasedEntity::PropertySimple;
RPropertyTypeId RTextBasedEntity::PropertyPositionX;
RPropertyTypeId RTextBasedEntity::PropertyPositionY;
RPropertyTypeId RTextBasedEntity::PropertyPositionZ;
RPropertyTypeId RTextBasedEntity::PropertyText;
RPropertyTypeId RTextBasedEntity::PropertyPlainText;
RPropertyTypeId RTextBasedEntity::PropertyTextStyle;
RPropertyTypeId RTextBasedEntity::PropertyFontName;
RPropertyTypeId RTextBasedEntity::PropertyHeight;
RPropertyTypeId RTextBasedEntity::PropertyWidth;
RPropertyTypeId RTextBasedEntity::PropertyAngle;
RPropertyTypeId RTextBasedEntity::PropertyXScale;
RPropertyTypeId RTextBasedEntity::PropertyBold;
RPropertyTypeId RTextBasedEntity::PropertyItalic;
RPropertyTypeId RTextBasedEntity::PropertyLineSpacingFactor;
RPropertyTypeId RTextBasedEntity::PropertyHAlign;
RPropertyTypeId RTextBasedEntity::PropertyVAlign;
RPropertyTypeId RTextBasedEntity::PropertyBackward;
RPropertyTypeId RTextBasedEntity::PropertyUpsideDown;


RTextBasedEntity::RTextBasedEntity(RDocument* document) :
    REntity(document) {
}

RTextBasedEntity::~RTextBasedEntity() {
}

void RTextBasedEntity::init() {
    RTextBasedEntity::PropertyCustom.generateId(RTextBasedEntity::getRtti(), RObject::PropertyCustom);
    RTextBasedEntity::PropertyHandle.generateId(RTextBasedEntity::getRtti(), RObject::PropertyHandle);
    RTextBasedEntity::PropertyType.generateId(RTextBasedEntity::getRtti(), REntity::PropertyType);
    RTextBasedEntity::PropertyBlock.generateId(RTextBasedEntity::getRtti(), REntity::PropertyBlock);
    RTextBasedEntity::PropertyLayer.generateId(RTextBasedEntity::getRtti(), REntity::PropertyLayer);
    RTextBasedEntity::PropertyLinetype.generateId(RTextBasedEntity::getRtti(), REntity::PropertyLinetype);
    RTextBasedEntity::PropertyLinetypeScale.generateId(RTextBasedEntity::getRtti(), REntity::PropertyLinetypeScale);
    RTextBasedEntity::PropertyLineweight.generateId(RTextBasedEntity::getRtti(), REntity::PropertyLineweight);
    RTextBasedEntity::PropertyColor.generateId(RTextBasedEntity::getRtti(), REntity::PropertyColor);
    RTextBasedEntity::PropertyDisplayedColor.generateId(RTextBasedEntity::getRtti(), REntity::PropertyDisplayedColor);
    RTextBasedEntity::PropertyDrawOrder.generateId(RTextBasedEntity::getRtti(), REntity::PropertyDrawOrder);

    RTextBasedEntity::PropertySimple.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Simple"));
    RTextBasedEntity::PropertyPositionX.generateId(RTextBasedEntity::getRtti(), QT_TRANSLATE_NOOP("REntity", "Text Position"), QT_TRANSLATE_NOOP("REntity", "X"), false, RPropertyAttributes::Geometry);
    RTextBasedEntity::PropertyPositionY.generateId(RTextBasedEntity::getRtti(), QT_TRANSLATE_NOOP("REntity", "Text Position"), QT_TRANSLATE_NOOP("REntity", "Y"), false, RPropertyAttributes::Geometry);
    RTextBasedEntity::PropertyPositionZ.generateId(RTextBasedEntity::getRtti(), QT_TRANSLATE_NOOP("REntity", "Text Position"), QT_TRANSLATE_NOOP("REntity", "Z"), false, RPropertyAttributes::Geometry);
    RTextBasedEntity::PropertyText.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Text"));
    RTextBasedEntity::PropertyPlainText.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Plain Text"));
    RTextBasedEntity::PropertyTextStyle.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Style"));
    RTextBasedEntity::PropertyFontName.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Font Name"));
    RTextBasedEntity::PropertyHeight.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Text Height"), false, RPropertyAttributes::Geometry);
    RTextBasedEntity::PropertyWidth.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Text Width"), false, RPropertyAttributes::Geometry);
    RTextBasedEntity::PropertyAngle.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Text Angle"), false, RPropertyAttributes::Geometry);
    RTextBasedEntity::PropertyXScale.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "X Scale"));
    RTextBasedEntity::PropertyBold.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Bold"));
    RTextBasedEntity::PropertyItalic.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Italic"));
    RTextBasedEntity::PropertyLineSpacingFactor.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Line Spacing"));
    RTextBasedEntity::PropertyHAlign.generateId(RTextBasedEntity::getRtti(), QT_TRANSLATE_NOOP("REntity", "Alignment"), QT_TRANSLATE_NOOP("REntity", "Horizontal"));
    RTextBasedEntity::PropertyVAlign.generateId(RTextBasedEntity::getRtti(), QT_TRANSLATE_NOOP("REntity", "Alignment"), QT_TRANSLATE_NOOP("REntity", "Vertical"));
    RTextBasedEntity::PropertyBackward.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Backward"));
    RTextBasedEntity::PropertyUpsideDown.generateId(RTextBasedEntity::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Upside Down"));
}

/**
 * \return True if text styles and the x-scale of texts are offered in the
 * user interface. These are features of QCAD Professional: without its
 * script plugin, the properties "Style" and "X Scale" of texts are marked
 * as invisible. They are still part of the data model, of import and
 * of export.
 */
bool RTextBasedEntity::hasTextStyleSupport() {
    static int cached = -1;
    if (cached!=-1) {
        return cached==1;
    }
    // same check as hasPlugin("PROTOOLS") in scripts/library.js:
    bool ret = RPluginLoader::hasPlugin("PROTOOLS") || QFileInfo("scripts/Pro").exists();
    if (RPluginLoader::countPlugins()>0) {
        // plugins are loaded, result is final:
        cached = ret ? 1 : 0;
    }
    return ret;
}

/**
 * \return The given attributes for a property whose value is defined by the
 * text style of this text. If this text has a text style, changing such a
 * property can turn the text into a custom text, which has to be recorded
 * for undo / redo.
 */
RPropertyAttributes RTextBasedEntity::getTextStyleValueAttributes(RPropertyAttributes attr) const {
    if (getData().getTextStyleId()!=RObject::INVALID_ID) {
        attr.setAffectsOtherProperties(true);
    }
    return attr;
}

/**
 * Called after the given property has been set. Turns this text into a
 * custom text (no text style) if the property is defined by the text style
 * of this text and its value is now different from that of the text style.
 *
 * Does nothing while auto updates are blocked (undo / redo, import), where
 * the text style reference is set explicitly.
 */
void RTextBasedEntity::updateTextStyleReference(RPropertyTypeId propertyTypeId) {
    RTextBasedData& d = getData();
    if (d.getTextStyleId()==RObject::INVALID_ID || d.getAutoUpdatesBlocked()) {
        return;
    }
    const RDocument* doc = getDocument();
    if (doc==NULL) {
        return;
    }
    QSharedPointer<RTextStyle> style = doc->queryTextStyleDirect(d.getTextStyleId());
    if (style.isNull()) {
        return;
    }

    bool deviates = false;
    if (propertyTypeId == PropertyFontName) {
        deviates = d.getFontName().compare(style->getFontName(), Qt::CaseInsensitive)!=0;
    }
    else if (propertyTypeId == PropertyBold) {
        deviates = d.isBold()!=style->isBold();
    }
    else if (propertyTypeId == PropertyItalic) {
        deviates = d.isItalic()!=style->isItalic();
    }
    else if (propertyTypeId == PropertyXScale) {
        deviates = !RMath::fuzzyCompare(d.getXScale(), style->getWidthFactor());
    }
    else if (propertyTypeId == PropertyHeight) {
        deviates = style->hasFixedTextHeight() && !RMath::fuzzyCompare(d.getTextHeight(), style->getTextHeight());
    }
    else if (propertyTypeId == PropertyBackward) {
        deviates = d.isSimple() && d.isBackward()!=style->isBackward();
    }
    else if (propertyTypeId == PropertyUpsideDown) {
        deviates = d.isSimple() && d.isUpsideDown()!=style->isUpsideDown();
    }

    if (deviates) {
        d.setTextStyleId(RObject::INVALID_ID);
    }
}

bool RTextBasedEntity::setProperty(RPropertyTypeId propertyTypeId,
        const QVariant& value, RTransaction* transaction) {
    bool ret = REntity::setProperty(propertyTypeId, value, transaction);

    //ret = ret || RObject::setMember(getData().simple, value, PropertySimple == propertyTypeId);
    ret = ret || RObject::setMember(getData().alignmentPoint.x, value, PropertyPositionX == propertyTypeId);
    ret = ret || RObject::setMember(getData().alignmentPoint.y, value, PropertyPositionY == propertyTypeId);
    ret = ret || RObject::setMember(getData().alignmentPoint.z, value, PropertyPositionZ == propertyTypeId);
    ret = ret || RObject::setMember(getData().text, value, PropertyText == propertyTypeId);
    if (PropertyTextStyle == propertyTypeId) {
        // assign text style or "Custom" (no text style):
        RDocument* doc = getDocument();
        RObject::Id id = RObject::INVALID_ID;
        bool ok = true;
        bool byName = true;
        if (RS::getMetaType(value) == RS::String) {
            QString n = value.toString();
            if (!n.isEmpty() && n!=getCustomTextStyleLabel() && n.compare("Custom", Qt::CaseInsensitive)!=0) {
                if (doc!=NULL) {
                    id = doc->getTextStyleId(n);
                }
                if (id==RObject::INVALID_ID) {
                    // style does not exist:
                    ok = false;
                }
            }
        }
        else {
            // ID: sets the reference only and never changes other values.
            // This is what undo / redo replay, where the values of the
            // entity are restored by their own properties:
            id = value.toInt(&ok);
            byName = false;
        }
        if (ok) {
            getData().setTextStyleId(id);
            if (byName && id!=RObject::INVALID_ID && doc!=NULL) {
                // assigning a style copies the style values to the entity,
                // assigning "Custom" leaves all values unchanged:
                QSharedPointer<RTextStyle> style = doc->queryTextStyleDirect(id);
                if (!style.isNull()) {
                    getData().applyTextStyle(*style);
                }
            }
            ret = true;
        }
    }
    ret = ret || RObject::setMember(getData().fontName, value, PropertyFontName == propertyTypeId);
    ret = ret || RObject::setMember(getData().textHeight, value, PropertyHeight == propertyTypeId);
    ret = ret || RObject::setMember(getData().textWidth, value, PropertyWidth == propertyTypeId);
    ret = ret || RObject::setMember(getData().angle, value, PropertyAngle == propertyTypeId);
    if (PropertyXScale == propertyTypeId) {
        // no negative x-scale:
        bool ok;
        double d = value.toDouble(&ok);
        if (ok) {
            setXScale(d);
            ret = true;
        }
    }
    else if (PropertyBold == propertyTypeId) {
        setBold(value.toBool());
        ret = true;
    }
    else if (PropertyItalic == propertyTypeId) {
        setItalic(value.toBool());
        ret = true;
    }
    else if (PropertySimple == propertyTypeId) {
        bool wasSimple = isSimple();
        setSimple(value.toBool());
        if (!wasSimple && isSimple() && getTextStyleId()!=RObject::INVALID_ID && getDocument()!=NULL) {
            // backward and upside down only apply to simple texts:
            // a text that becomes a simple text takes them from its text style:
            QSharedPointer<RTextStyle> style = getDocument()->queryTextStyleDirect(getTextStyleId());
            if (!style.isNull()) {
                setBackward(style->isBackward());
                setUpsideDown(style->isUpsideDown());
            }
        }
        ret = true;
    }
    else if (PropertyBackward == propertyTypeId) {
        setBackward(value.toBool());
        ret = true;
    }
    else if (PropertyUpsideDown == propertyTypeId) {
        setUpsideDown(value.toBool());
        ret = true;
    }
    //ret = ret || RObject::setMember(getData().bold, value, PropertyBold == propertyTypeId);
    //ret = ret || RObject::setMember(getData().italic, value, PropertyItalic == propertyTypeId);
    ret = ret || RObject::setMember((int&)getData().horizontalAlignment, value.value<int>(), PropertyHAlign == propertyTypeId);
    ret = ret || RObject::setMember((int&)getData().verticalAlignment, value.value<int>(), PropertyVAlign == propertyTypeId);

    if (PropertyLineSpacingFactor == propertyTypeId) {
        if (value.toDouble()>=0.0) {
            ret = ret || RObject::setMember(getData().lineSpacingFactor, value, true);
        }
    }

    if (ret) {
        getData().update();
    }
    if (ret) {
        updateTextStyleReference(propertyTypeId);
    }

    return ret;
}

QPair<QVariant, RPropertyAttributes> RTextBasedEntity::getProperty(
        RPropertyTypeId& propertyTypeId, bool humanReadable, bool noAttributes, bool showOnRequest) {

    if (propertyTypeId == PropertySimple) {
        return qMakePair(QVariant(getData().isSimple()), RPropertyAttributes(RPropertyAttributes::AffectsOtherProperties));
    } else if (propertyTypeId == PropertyPositionX) {
        return qMakePair(QVariant(getData().alignmentPoint.x), RPropertyAttributes());
    } else if (propertyTypeId == PropertyPositionY) {
        return qMakePair(QVariant(getData().alignmentPoint.y), RPropertyAttributes());
    } else if (propertyTypeId == PropertyPositionZ) {
        return qMakePair(QVariant(getData().alignmentPoint.z), RPropertyAttributes());
    } else if (propertyTypeId == PropertyText) {
        return qMakePair(QVariant(getData().text), RPropertyAttributes(RPropertyAttributes::RichText|RPropertyAttributes::Label));
    } else if (humanReadable && propertyTypeId == PropertyPlainText) {
        return qMakePair(QVariant(getData().getPlainText()), RPropertyAttributes(RPropertyAttributes::Label|RPropertyAttributes::ReadOnly));
    } else if (propertyTypeId == PropertyTextStyle) {
        if (humanReadable) {
            RPropertyAttributes attr;
            const RDocument* doc = getDocument();
            if (!noAttributes && doc!=NULL) {
                QStringList list = RS::sortAlphanumerical(RS::toList<QString>(doc->getTextStyleNames()));
                list.prepend(getCustomTextStyleLabel());
                attr.setChoices(list);
            }
            attr.setAffectsOtherProperties(true);
            if (!hasTextStyleSupport()) {
                attr.setInvisible(true);
            }
            QString n = getData().getTextStyleName();
            if (n.isEmpty()) {
                n = getCustomTextStyleLabel();
            }
            return qMakePair(QVariant(n), attr);
        }
        else {
            // assigning a text style changes other properties, which
            // have to be recorded for undo / redo:
            return qMakePair(QVariant(getData().getTextStyleId()), RPropertyAttributes(RPropertyAttributes::AffectsOtherProperties));
        }
    } else if (propertyTypeId == PropertyFontName) {
        return qMakePair(QVariant(getData().fontName), getTextStyleValueAttributes(RPropertyAttributes(RPropertyAttributes::Style)));
    } else if (propertyTypeId == PropertyHeight) {
        return qMakePair(QVariant(getData().textHeight), getTextStyleValueAttributes(RPropertyAttributes()));
    } else if (propertyTypeId == PropertyWidth) {
        return qMakePair(QVariant(getData().textWidth), RPropertyAttributes());
    } else if (propertyTypeId == PropertyAngle) {
        return qMakePair(QVariant(getData().angle), RPropertyAttributes(RPropertyAttributes::Angle));
    } else if (propertyTypeId == PropertyXScale) {
        RPropertyAttributes attr(RPropertyAttributes::UnitLess);
        if (!hasTextStyleSupport()) {
            attr.setInvisible(true);
        }
        return qMakePair(QVariant(getData().xScale), getTextStyleValueAttributes(attr));
    } else if (propertyTypeId == PropertyBold) {
        return qMakePair(QVariant(getData().isBold()), getTextStyleValueAttributes(RPropertyAttributes()));
    } else if (propertyTypeId == PropertyItalic) {
        return qMakePair(QVariant(getData().isItalic()), getTextStyleValueAttributes(RPropertyAttributes()));
    } else if (propertyTypeId == PropertyLineSpacingFactor) {
        return qMakePair(QVariant(getData().lineSpacingFactor), RPropertyAttributes(RPropertyAttributes::UnitLess));
    } else if (propertyTypeId == PropertyHAlign) {
//        return qMakePair(QVariant(getData().horizontalAlignment), RPropertyAttributes(RPropertyAttributes::AffectsOtherProperties));
        return qMakePair(QVariant(getData().horizontalAlignment), RPropertyAttributes());
    } else if (propertyTypeId == PropertyVAlign) {
//        return qMakePair(QVariant(getData().verticalAlignment), RPropertyAttributes(RPropertyAttributes::AffectsOtherProperties));
        return qMakePair(QVariant(getData().verticalAlignment), RPropertyAttributes());
    } else if (propertyTypeId == PropertyBackward) {
        return qMakePair(QVariant(getData().isBackward()), getTextStyleValueAttributes(RPropertyAttributes(isSimple() ? RPropertyAttributes::NoOptions : RPropertyAttributes::Invisible)));
    } else if (propertyTypeId == PropertyUpsideDown) {
        return qMakePair(QVariant(getData().isUpsideDown()), getTextStyleValueAttributes(RPropertyAttributes(isSimple() ? RPropertyAttributes::NoOptions : RPropertyAttributes::Invisible)));
    }

    return REntity::getProperty(propertyTypeId, humanReadable, noAttributes, showOnRequest);
}


void RTextBasedEntity::exportEntity(RExporter& e, bool preview, bool forceSelected) const {
    Q_UNUSED(preview)

    // TODO: use transforms:
    // use reference, so we don't loose aspects of attribute definition and other derived entity types:
    const RTextBasedData& data = getData();
//    data.move(-getAlignmentPoint());
//    data.rotate(-getAngle(), RVector(0,0));
//    data.setXScale(1.0);

//    RTransform t;
//    t.translate(getAlignmentPoint().x, getAlignmentPoint().y);
//    t.rotate(RMath::rad2deg(getAngle()));
//    t.scale(getXScale(), 1);
//    e.exportTransform(t);

    if (e.isTextRenderedAsText()) {
        // export text as text and return part that cannot be rendered as text as paths:
        QList<RPainterPath> paths = e.exportText(data, forceSelected);

        // export part of text that can only be rendered as painter paths (CAD fonts):
        e.exportPainterPaths(paths, getPosition().z);
    }
    else {
        e.exportPainterPathSource(data, getPosition().z);
    }

//    e.exportEndTransform();
}

QSharedPointer<REntity> RTextBasedEntity::scaleNonUniform(const RVector& scaleFactors, const RVector& center) {
    return QSharedPointer<REntity>();
}

void RTextBasedEntity::print(QDebug dbg) const {
    dbg.nospace() << "RTextBasedEntity(";
    REntity::print(dbg);
    dbg.nospace() << ", alignmentPoint: " << getAlignmentPoint()
                  << ", position: " << getPosition()
                  << ", text: " << getPlainText()
                  << ", textHeight: " << getTextHeight()
                  << ", textWidth: " << getTextWidth()
                  << ", drawingDirection: " << getDrawingDirection()
                  << ")";
}
