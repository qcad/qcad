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
#include <QColorDialog>
#include <QColor>

#include "RColorCombo.h"
#include "RColorDialog.h"
#include "RColor.h"

RColorCombo::RColorCombo(QWidget *parent) :
    QComboBox(parent), onlyFixed(false), showAlphaChannel(false), showSystemColors(false), showStandardColors(true) {
    setIconSize(QSize(16, 10));
    init();
    connect(this, SIGNAL(currentIndexChanged(int)),
            this, SLOT(colorChanged(int)));
}

void RColorCombo::init() {
    clear();
    setMaxVisibleItems(20);
    QVariant v;
    QListIterator<QPair<QString, RColor> > it(RColor::getList(onlyFixed));
    QColor prev;

    RColor defaultColor;
    if (!defaultColorName.isEmpty()) {
        defaultColor = RColor(defaultColorName);
    }
    if (defaultColor.isValid()) {
        // default color, e.g. built-in color of a widget style:
        v.setValue(defaultColor);
        addItem(RColor::getIcon(defaultColor, iconSize()), tr("Default"), v);
    }

    if (showSystemColors) {
        // system colors (palette of the platform theme), labeled with the
        // names of the QPalette color roles:
        QList<QPair<QString, RColor> > systemList = RColor::getSystemList();
        for (int k=0; k<systemList.length(); k++) {
            if (!systemList[k].second.isValid()) {
                continue;
            }
            v.setValue(systemList[k].second);
            addItem(RColor::getIcon(systemList[k].second, iconSize()), systemList[k].first, v);
            setItemData(count()-1, true, SystemRole);
        }
    }

    if (showStandardColors && count()>0) {
        insertSeparator(count());
    }

    int i = 0;
    bool lastIsSeparator = false;
    while (showStandardColors && it.hasNext()) {
        QPair<QString, RColor> p = it.next();

        if (p.second.isValid()) {
            v.setValue(p.second);
            addItem(RColor::getIcon(p.second, iconSize()), p.first, v);
            lastIsSeparator = false;
        } else {
            // separator:
            if (p.first=="---") {
                if (!lastIsSeparator) {
                    insertSeparator(count());
                }
                lastIsSeparator = true;
                continue;
            }
            else {
                // others...
                if (!lastIsSeparator) {
                    insertSeparator(count());
                }
                addItem(RColor::getIcon(p.second, iconSize()), p.first);
                // mark the "Others..." item so it can be found later,
                // independent of its position (user palette colors may follow):
                setItemData(count()-1, true, OthersRole);
                lastIsSeparator = false;
                continue;
            }
        }

//        if (p.second==RColor(QString("#ffffff")) && prev==RColor(QString("#c0c0c0")) && i<25) {
//            if (!lastIsSeparator) {
//                insertSeparator(count());
//            }
//            lastIsSeparator = true;
//        }

        prev = p.second;
        i++;
    }

    if (!showStandardColors) {
        // only default and system colors (and a custom color, see setColor):
        if (defaultColor.isValid()) {
            setColor(defaultColor);
        }
        else if (count()>0) {
            currentColor = itemData(0).value<RColor>();
            setCurrentIndex(0);
        }
    }
    else if (!onlyFixed) {
        setColor(RColor(RColor::ByLayer));
    } else {
        setColor(RColor(Qt::black));
    }
}

bool RColorCombo::getOnlyFixed() {
    return onlyFixed;
}

void RColorCombo::setOnlyFixed(bool onlyFixed) {
    this->onlyFixed = onlyFixed;
    init();
}

bool RColorCombo::getShowAlphaChannel() {
    return showAlphaChannel;
}

void RColorCombo::setShowAlphaChannel(bool showAlphaChannel) {
    this->showAlphaChannel = showAlphaChannel;
    init();
}

bool RColorCombo::getShowSystemColors() {
    return showSystemColors;
}

/**
 * Shows the system colors (RColor::getSystemList) at the top of the list.
 */
void RColorCombo::setShowSystemColors(bool showSystemColors) {
    this->showSystemColors = showSystemColors;
    init();
}

void RColorCombo::colorChanged(int index) {
    if (index<0) {
        return;
    }

    emit dialogRunning(true);
    if (!itemData(index).isValid()) {
        QColor clr;
        if (isVisible()) {
            clr = QColorDialog::getColor(currentColor, NULL, "",
                    showAlphaChannel ? QColorDialog::ShowAlphaChannel
                            : (QColorDialog::ColorDialogOption) 0);

            // the user may have added the chosen color to the custom colors
            // of the dialog: store them for the next session:
            RColorDialog::saveCustomColors();
        }
        if (clr.isValid()) {
            currentColor = clr;
        }
        setColor(currentColor);
    } else {
        if (!itemData(index).value<RColor> ().isValid()) {
            return;
        }
        currentColor = itemData(index).value<RColor> ();
    }
    emit valueChanged(currentColor);
    emit dialogRunning(false);
}

RColor RColorCombo::getColor() {
    return currentColor;
}

bool RColorCombo::getShowStandardColors() const {
    return showStandardColors;
}

/**
 * Shows or hides the standard colors (RColor::getList) and "Others...".
 */
void RColorCombo::setShowStandardColors(bool on) {
    showStandardColors = on;
    init();
}

QString RColorCombo::getDefaultColorName() const {
    return defaultColorName;
}

/**
 * Adds an item "Default" with the given color (e.g. "#ffffff") at the top
 * of the list.
 */
void RColorCombo::setDefaultColorName(const QString& name) {
    defaultColorName = name;
    init();
}

/**
 * \return Name of the chosen system color (QPalette color role name, e.g.
 * "Window") or an empty string if the chosen color is not a system color.
 * A chosen system color is a reference to that color, not its current value.
 */
QString RColorCombo::getSystemColor() const {
    int i = currentIndex();
    if (i<0 || !itemData(i, SystemRole).toBool()) {
        return QString();
    }
    return itemText(i);
}

/**
 * Chooses the system color with the given name (QPalette color role name).
 */
void RColorCombo::setSystemColor(const QString& name) {
    for (int i = 0; i < count(); ++i) {
        if (itemData(i, SystemRole).toBool() && itemText(i)==name) {
            currentColor = itemData(i).value<RColor> ();
            setCurrentIndex(i);
            return;
        }
    }
}

void RColorCombo::setColor(const RColor& col) {
    for (int i = 0; i < count(); ++i) {
        // system colors are references, only chosen by name (setSystemColor):
        if (itemData(i, SystemRole).toBool()) {
            continue;
        }
        if (itemData(i).isValid()) {
            RColor c = itemData(i).value<RColor> ();
            if (c==col) {
                currentColor = c;
                setCurrentIndex(i);
                return;
            }
        }
    }
    if (!col.isFixed() || !col.isValid()) {
        return;
    }
    currentColor = col;
    QVariant v;
    v.setValue(currentColor);
    blockSignals(true);
    QString custom = tr("Custom");
    int i = findText(custom, Qt::MatchExactly);
    if (i != -1) {
        removeItem(i);
    }
    // always insert the custom color item right before "Others...":
    int idx = getOthersIndex();
    if (idx==-1) {
        idx = count();
    }
    insertItem(idx, RColor::getIcon(currentColor, iconSize()), custom, v);
    setCurrentIndex(idx);
    blockSignals(false);
}

/**
 * \return Index of the "Others..." item or -1.
 */
int RColorCombo::getOthersIndex() const {
    for (int i = 0; i < count(); ++i) {
        if (itemData(i, OthersRole).toBool()) {
            return i;
        }
    }
    return -1;
}
