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

function ThemePreferences(guiAction) {
    EAction.call(this, guiAction);
}

ThemePreferences.prototype = new EAction();

ThemePreferences.getPreferencesCategory = function() {
    // no themes under macOS:
    // if (RS.getSystemId()==="osx") {
    //     return undefined;
    // }

    return [qsTr("General", "PrefSectionTitle"), qsTr("Theme")];
};

/**
 * Colors of the Default (Modern) theme that can be customized, in display
 * order: [ role name, label ]. The role names are those of the Modern style
 * plugin (QCadModernStyle::roleName). Settings keys are
 * Theme/ColorLight[Role] and Theme/ColorDark[Role]. The style plugin
 * registers its built-in colors as runtime defaults of these keys.
 */
ThemePreferences.getColorRoles = function() {
    return [
        [ "Window",           qsTr("Window background") ],
        [ "Chrome",           qsTr("Toolbars and status bar") ],
        [ "Base",             qsTr("Lists and input fields") ],
        [ "AltBase",          qsTr("Alternating rows") ],
        [ "Text",             qsTr("Text") ],
        [ "TextMuted",        qsTr("Secondary text and icons") ],
        [ "TextSubtle",       qsTr("Status bar text") ],
        [ "TextFaint",        qsTr("Hints, units and shortcuts") ],
        [ "TextDisabled",     qsTr("Disabled text") ],
        [ "Hairline",         qsTr("Separator lines") ],
        [ "Border",           qsTr("Borders") ],
        [ "Accent",           qsTr("Accent") ],
        [ "AccentHover",      qsTr("Accent (hover)") ],
        [ "AccentPressed",    qsTr("Accent (pressed)") ],
        [ "AccentTint",       qsTr("Selection") ],
        [ "AccentTintBorder", qsTr("Selection border") ],
        [ "Hover",            qsTr("Hover highlight") ],
        [ "Pressed",          qsTr("Pressed highlight") ],
        [ "TooltipBg",        qsTr("Tooltip background") ],
        [ "TooltipText",      qsTr("Tooltip text") ]
    ];
};

/**
 * \return True if the colors of the Default theme can be customized, i.e.
 * the Modern style plugin is loaded and has registered its colors.
 */
ThemePreferences.hasThemeColors = function() {
    return isFunction(RSettings.hasDefaultValue) && RSettings.hasDefaultValue("Theme/ColorLightWindow");
};

ThemePreferences.initPreferences = function(pageWidget, calledByPrefDialog, document) {
    var cb = pageWidget.findChild("ThemeName");
    // the Modern style plugin, if loaded, is the Default theme and sets the
    // theme name to "Modern" at startup. Storing "Default" instead would
    // drop the theme (icons) of the plugin when preferences are applied:
    var defaultTheme = "Default";
    if (RSettings.getStringValue("Theme/ThemeName", "")==="Modern") {
        defaultTheme = "Modern";
    }
    cb.addItem("Default", defaultTheme);

    var d = new QDir("themes");
    var fs = makeQDirFilters(QDir.NoDotAndDotDot, QDir.Readable, QDir.Dirs, QDir.Executable);
    var sf = makeQDirSortFlags(QDir.Name);
    var themes = d.entryList([], fs, sf);
    for (var i=0; i<themes.length; i++) {
        cb.addItem(themes[i], themes[i]);
    }

    ThemePreferences.initColors(pageWidget);
};

/**
 * Fills the list of customizable colors of the Default theme (left) and
 * adds a page with a light and a dark mode color chooser for every color
 * (right). The combo boxes are named after their settings keys, they are
 * restored and saved with the page.
 */
ThemePreferences.initColors = function(pageWidget) {
    var groupBox = pageWidget.findChild("ColorsGroupBox");
    if (isNull(groupBox)) {
        return;
    }

    // native controls of the operating system instead of the widget style
    // of the Default theme (Theme/NativeWidgets, read by the Modern style
    // plugin at startup):
    var nativeWidgets = pageWidget.findChild("NativeWidgets");

    if (!ThemePreferences.hasThemeColors()) {
        // Default theme (Modern style plugin) not loaded:
        groupBox.hide();
        if (!isNull(nativeWidgets)) {
            nativeWidgets.hide();
        }
        return;
    }

    var list = pageWidget.findChild("ColorList");
    var stack = pageWidget.findChild("ColorStack");
    var roles = ThemePreferences.getColorRoles();
    var modes = [ [ "Light", qsTr("Light Mode:") ], [ "Dark", qsTr("Dark Mode:") ] ];
    for (var i=0; i<roles.length; i++) {
        var role = roles[i][0];
        list.addItem(roles[i][1]);

        // named, so the combo boxes on the page are found when the
        // preferences are restored and saved:
        var page = new QWidget(stack);
        page.objectName = "ColorPage" + role;
        var layout = new QGridLayout(page);
        layout.setColumnStretch(1, 1);

        for (var m=0; m<modes.length; m++) {
            var key = "Color" + modes[m][0] + role;
            layout.addWidget(new QLabel(modes[m][1], page), m, 0);

            // built-in color of the style ("Default") and the colors of
            // the system palette, labeled with the QPalette color role
            // names. No "By Layer" / "By Block", no CAD standard colors:
            var combo = new RColorCombo(page);
            combo.objectName = key;
            combo.setOnlyFixed(true);
            combo.setProperty("showSystemColors", true);
            combo.setProperty("showStandardColors", false);
            combo.setProperty("defaultColorName", RSettings.getDefaultValue("Theme/" + key));
            layout.addWidget(combo, m, 1);

            // custom color from color dialog:
            var button = new QToolButton(page);
            button.text = "...";
            button.toolTip = qsTr("Choose custom color");
            ThemePreferences.initColorButton(pageWidget, button, combo);
            layout.addWidget(button, m, 2);
        }
        layout.setRowStretch(modes.length, 1);
        stack.addWidget(page);
    }
    list.currentRow = 0;

    // colors are only used by the Default theme:
    var cb = pageWidget.findChild("ThemeName");
    var updateColors = function() {
        var isDefault = (cb.currentIndex===0);
        groupBox.visible = isDefault;
        if (!isNull(nativeWidgets)) {
            nativeWidgets.visible = isDefault;
            // colors are those of the widget style of the Default theme,
            // not used with native controls:
            groupBox.enabled = !nativeWidgets.checked;
        }
    };
    cb["currentIndexChanged(int)"].connect(updateColors);
    if (!isNull(nativeWidgets)) {
        nativeWidgets.toggled.connect(updateColors);
    }
    updateColors();
};

/**
 * Lets the user choose a custom color for the given combo box with the
 * color dialog of the system.
 */
ThemePreferences.initColorButton = function(pageWidget, button, combo) {
    button.clicked.connect(function() {
        var color = QColorDialog.getColor(new QColor(combo.getColor().name()), pageWidget);
        if (!color.isValid()) {
            // canceled:
            return;
        }
        combo.setColor(new RColor(color.name()));
        // RColorCombo.setColor does not signal the change:
        pageWidget.setProperty("hasChanged", true);
    });
};

ThemePreferences.applyPreferences = function(doc, mdiChild) {
    // TODO: does not work for all theme related settings:
    //applyTheme();
};
