/**
 * Copyright (c) 2019 by Andrew Mustun. All rights reserved.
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
#include <QRegularExpression>

#include "RTextStyle.h"
#include "RS.h"

RPropertyTypeId RTextStyle::PropertyCustom;
RPropertyTypeId RTextStyle::PropertyType;
RPropertyTypeId RTextStyle::PropertyHandle;
RPropertyTypeId RTextStyle::PropertyProtected;

RPropertyTypeId RTextStyle::PropertyName;
RPropertyTypeId RTextStyle::PropertyFontName;
RPropertyTypeId RTextStyle::PropertyFontFile;
RPropertyTypeId RTextStyle::PropertyBigFontFile;
RPropertyTypeId RTextStyle::PropertyBold;
RPropertyTypeId RTextStyle::PropertyItalic;
RPropertyTypeId RTextStyle::PropertyWidthFactor;
RPropertyTypeId RTextStyle::PropertyTextHeight;
RPropertyTypeId RTextStyle::PropertyObliqueAngle;
RPropertyTypeId RTextStyle::PropertyBackward;
RPropertyTypeId RTextStyle::PropertyUpsideDown;
RPropertyTypeId RTextStyle::PropertyVertical;

RTextStyle::RTextStyle() :
    RObject(),
    bold(false), italic(false),
    widthFactor(1.0), textHeight(0.0), obliqueAngle(0.0),
    backward(false), upsideDown(false), vertical(false) {
}

RTextStyle::RTextStyle(RDocument* document, const QString& name) :
    RObject(document),
    name(name.trimmed()),
    bold(false), italic(false),
    widthFactor(1.0), textHeight(0.0), obliqueAngle(0.0),
    backward(false), upsideDown(false), vertical(false) {
}

RTextStyle::~RTextStyle() {
}

void RTextStyle::init() {
    RTextStyle::PropertyCustom.generateId(RTextStyle::getRtti(), RObject::PropertyCustom);
    RTextStyle::PropertyType.generateId(RTextStyle::getRtti(), RObject::PropertyType);
    RTextStyle::PropertyHandle.generateId(RTextStyle::getRtti(), RObject::PropertyHandle);
    RTextStyle::PropertyProtected.generateId(RTextStyle::getRtti(), RObject::PropertyProtected);

    RTextStyle::PropertyName.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Name"));
    RTextStyle::PropertyFontName.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Font Name"));
    RTextStyle::PropertyFontFile.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Font File"));
    RTextStyle::PropertyBigFontFile.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Big Font File"));
    RTextStyle::PropertyBold.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Bold"));
    RTextStyle::PropertyItalic.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Italic"));
    RTextStyle::PropertyWidthFactor.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Width Factor"));
    RTextStyle::PropertyTextHeight.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Text Height"));
    RTextStyle::PropertyObliqueAngle.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Oblique Angle"));
    RTextStyle::PropertyBackward.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Backward"));
    RTextStyle::PropertyUpsideDown.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Upside Down"));
    RTextStyle::PropertyVertical.generateId(RTextStyle::getRtti(), "", QT_TRANSLATE_NOOP("REntity", "Vertical"));
}

/**
 * Sets the name of this style. The style "Standard" cannot be renamed.
 */
void RTextStyle::setName(const QString& n) {
    if (isStandard() && !name.isEmpty()) {
        return;
    }
    name = n.trimmed();
}

/**
 * \return True if the given name is a valid DXF/DWG symbol name
 * for a text style.
 */
bool RTextStyle::isValidName(const QString& n) {
    QString t = n.trimmed();
    if (t.isEmpty() || t.length()>255) {
        return false;
    }
    static QRegularExpression rx("[<>/\\\\\":;\\?\\*\\|,=`]");
    return !t.contains(rx);
}

bool RTextStyle::isAutoStyleName(const QString& n) {
    static QRegularExpression rx("^textstyle\\d+$", QRegularExpression::CaseInsensitiveOption);
    if (rx.match(n).hasMatch()) {
        return true;
    }
    return n.compare("QCADDimTextStyle", Qt::CaseInsensitive)==0;
}

bool RTextStyle::setProperty(RPropertyTypeId propertyTypeId, const QVariant& value, RTransaction* transaction) {
    bool ret = RObject::setProperty(propertyTypeId, value, transaction);

    if (PropertyName == propertyTypeId) {
        QString n = value.toString().trimmed();
        if (!isStandard() && !n.isEmpty() && n!=name) {
            name = n;
            ret = true;
        }
    }
    ret = ret || RObject::setMember(fontName, value, PropertyFontName == propertyTypeId);
    ret = ret || RObject::setMember(fontFile, value, PropertyFontFile == propertyTypeId);
    ret = ret || RObject::setMember(bigFontFile, value, PropertyBigFontFile == propertyTypeId);
    ret = ret || RObject::setMember(bold, value, PropertyBold == propertyTypeId);
    ret = ret || RObject::setMember(italic, value, PropertyItalic == propertyTypeId);
    if (PropertyWidthFactor == propertyTypeId) {
        bool ok;
        double d = value.toDouble(&ok);
        if (ok && d>0.0) {
            widthFactor = d;
            ret = true;
        }
    }
    else if (PropertyTextHeight == propertyTypeId) {
        bool ok;
        double d = value.toDouble(&ok);
        if (ok && d>=0.0) {
            textHeight = d;
            ret = true;
        }
    }
    ret = ret || RObject::setMember(obliqueAngle, value, PropertyObliqueAngle == propertyTypeId);
    ret = ret || RObject::setMember(backward, value, PropertyBackward == propertyTypeId);
    ret = ret || RObject::setMember(upsideDown, value, PropertyUpsideDown == propertyTypeId);
    ret = ret || RObject::setMember(vertical, value, PropertyVertical == propertyTypeId);

    return ret;
}

QPair<QVariant, RPropertyAttributes> RTextStyle::getProperty(RPropertyTypeId& propertyTypeId, bool humanReadable, bool noAttributes, bool showOnRequest) {
    if (propertyTypeId == PropertyName) {
        return qMakePair(QVariant(name), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyFontName) {
        return qMakePair(QVariant(fontName), RPropertyAttributes(RPropertyAttributes::Style));
    }
    else if (propertyTypeId == PropertyFontFile) {
        return qMakePair(QVariant(fontFile), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyBigFontFile) {
        return qMakePair(QVariant(bigFontFile), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyBold) {
        return qMakePair(QVariant(bold), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyItalic) {
        return qMakePair(QVariant(italic), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyWidthFactor) {
        return qMakePair(QVariant(widthFactor), RPropertyAttributes(RPropertyAttributes::UnitLess));
    }
    else if (propertyTypeId == PropertyTextHeight) {
        return qMakePair(QVariant(textHeight), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyObliqueAngle) {
        return qMakePair(QVariant(obliqueAngle), RPropertyAttributes(RPropertyAttributes::Angle));
    }
    else if (propertyTypeId == PropertyBackward) {
        return qMakePair(QVariant(backward), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyUpsideDown) {
        return qMakePair(QVariant(upsideDown), RPropertyAttributes());
    }
    else if (propertyTypeId == PropertyVertical) {
        return qMakePair(QVariant(vertical), RPropertyAttributes());
    }

    return RObject::getProperty(propertyTypeId, humanReadable, noAttributes, showOnRequest);
}

/**
 * Stream operator for QDebug
 */
QDebug operator<<(QDebug dbg, const RTextStyle& s) {
    dbg.nospace()
       << "RTextStyle("
       << (RObject&) s
       << ", name: " << s.getName()
       << ", fontName: " << s.getFontName()
       << ", fontFile: " << s.getFontFile()
       << ", bold: " << s.isBold()
       << ", italic: " << s.isItalic()
       << ", widthFactor: " << s.getWidthFactor()
       << ", textHeight: " << s.getTextHeight()
       << ")";
    return dbg.space();
}
