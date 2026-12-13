/**
 * Copyright (c) 2011-2020 by Andrew Mustun. All rights reserved.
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

include("scripts/EAction.js");

function UiPreferences(guiAction) {
    EAction.call(this, guiAction);
}

UiPreferences.prototype = new EAction();

UiPreferences.getPreferencesCategory = function() {
    return [qsTr("General", "PrefSectionTitle"), qsTr("User Interface")];
};

UiPreferences.initPreferences = function(pageWidget, calledByPrefDialog, document) {
    // themes designed for one appearance only (e.g. Classic: light,
    // Classic Dark: dark) override the appearance chosen here:
    var groupBox = pageWidget.findChild("Appearance");
    if (isNull(groupBox) || !isFunction(RSettings.getAppearance)) {
        return;
    }
    var stored = RSettings.getStringValue("Ui/Appearance", "Auto");
    if (RSettings.getAppearance().toLowerCase()!==stored.toLowerCase()) {
        groupBox.enabled = false;
        groupBox.toolTip = qsTr("The appearance is defined by the current theme.");
    }
};

UiPreferences.applyPreferences = function(doc, mdiChild) {
    if (!isNull(doc)) {
        // called once per open drawing, appearance is global:
        return;
    }

    // light / dark / auto appearance:
    if (isFunction(RSettings.applyAppearance)) {
        RSettings.applyAppearance();
    }
};
