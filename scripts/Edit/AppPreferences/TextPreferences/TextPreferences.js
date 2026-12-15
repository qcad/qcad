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

include("../../EAction.js");
include("../../WidgetFactory.js");

function TextPreferences(guiAction) {
    EAction.call(this, guiAction);
}

TextPreferences.prototype = new EAction();

TextPreferences.getPreferencesCategory = function() {
    return [qsTr("Draw", "PrefSectionTitle"), qsTr("Text")];
};

TextPreferences.initPreferences = function(pageWidget, calledByPrefDialog, document) {
    // underline of misspelled words in the text dialog (spell checker module):
    var cbUnderline = pageWidget.findChild("SpellCheckUnderline");
    if (!isNull(cbUnderline)) {
        if (cbUnderline.count===0) {
            cbUnderline.addItem(qsTr("More Visible"), "Visible");
            cbUnderline.addItem(qsTr("System"), "System");
        }
        var idx = cbUnderline.findData(RSettings.getStringValue("Text/SpellCheckUnderline", "Visible"));
        cbUnderline.currentIndex = idx===-1 ? 0 : idx;
        if (typeof(RSpellHighlighter)==="undefined") {
            // no spell checker module:
            cbUnderline.visible = false;
            var lUnderline = pageWidget.findChild("SpellCheckUnderline_Label");
            if (!isNull(lUnderline)) {
                lUnderline.visible = false;
            }
        }
    }

    var cbUseReducedList = pageWidget.findChild("UseReducedFontList");
    var lReducedList = pageWidget.findChild("ReducedFontList");
    var bCheckAll = pageWidget.findChild("CheckAll");
    var bUncheckAll = pageWidget.findChild("UncheckAll");

    lReducedList.enabled = cbUseReducedList.checked;

    // add CAD fonts to list:
    var cadList = RFontList.getNames();
    lReducedList.addItems(cadList);

    // add system fonts to list:
    var families;
    if (RSettings.getQtVersion() >= 0x060000) {
        families = QFontDatabase.families();
    }
    else {
        var fontDb = new RFontDatabase();
        families = fontDb.families();
    }

    lReducedList.addItems(families);

    var list = RSettings.getValue("Text/ReducedFontList", []);
    if (isNull(list)) {
        list = [];
    }

    for (var row = 0; row<lReducedList.count; row++) {
        var item = lReducedList.item(row);
        var flags;
        if (RSettings.getQtVersion() >= 0x060000) {
            flags = makeQtItemFlags(item.flags(), Qt.ItemIsUserCheckable);
        }
        else {
            flags = new Qt.ItemFlags(item.flags() | Qt.ItemIsUserCheckable);
        }

        // always check 'standard' and make it immutable:
        if (item.text().toLowerCase()==="standard") {
            item.setCheckState(Qt.Checked);
            if (RSettings.getQtVersion() >= 0x060000) {
                flags = makeQtItemFlags(item.flags() & ~(Qt.ItemIsUserCheckable | Qt.ItemIsEnabled));
            }
            else {
                flags = new Qt.ItemFlags(item.flags() & ~(Qt.ItemIsUserCheckable | Qt.ItemIsEnabled));
            }
        }
        else if (list.contains(item.text())) {
            item.setCheckState(Qt.Checked);
        }
        else {
            item.setCheckState(Qt.Unchecked);
        }
        item.setFlags(flags);
    }

    bCheckAll.clicked.connect(function() {
        for (var row = 0; row<lReducedList.count; row++) {
            var item = lReducedList.item(row);
            item.setCheckState(Qt.Checked);
        }
    });
    bUncheckAll.clicked.connect(function() {
        for (var row = 0; row<lReducedList.count; row++) {
            var item = lReducedList.item(row);
            if (item.text().toLowerCase()==="standard") {
                continue;
            }
            item.setCheckState(Qt.Unchecked);
        }
    });

    lReducedList.setProperty("Loaded", true);
};

TextPreferences.savePreferences = function(pageWidget, calledByPrefDialog, document) {
    var cbUnderline = pageWidget.findChild("SpellCheckUnderline");
    if (!isNull(cbUnderline) && cbUnderline.currentIndex!==-1) {
        RSettings.setValue("Text/SpellCheckUnderline", cbUnderline.itemData(cbUnderline.currentIndex));
    }

    var cbUseReducedList = pageWidget.findChild("UseReducedFontList");
    var lReducedList = pageWidget.findChild("ReducedFontList");

    var list = [];

    if (cbUseReducedList.checked) {
        for (var row = 0; row<lReducedList.count; row++) {
            var item = lReducedList.item(row);
            if (item.checkState()===Qt.Checked) {
                list.push(item.text());
            }
        }
    }

    RSettings.setValue("Text/ReducedFontList", list);
    lReducedList.setProperty("Saved", true);
};
