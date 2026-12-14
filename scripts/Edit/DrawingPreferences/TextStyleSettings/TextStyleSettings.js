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

/**
 * Drawing preferences page for the text styles of a drawing (Styles > Text).
 *
 * The page works on a model (plain objects, see TextStyleSettings.loadModel)
 * which is only applied to the document when the preferences dialog is
 * accepted (TextStyleSettings.applyModel).
 */
function TextStyleSettings() {
}

TextStyleSettings.getPreferencesCategory = function(appPreferences) {
    if (appPreferences) {
        // no application wide defaults for text styles:
        return undefined;
    }
    return [ qsTr("Styles", "PrefSectionTitle"), qsTr("Text") ];
};

/**
 * \return Model with the text styles of the given document:
 * { styles: [ { id, name, fontName, bold, italic, textHeight, widthFactor,
 *               backward, upsideDown, removed, reassignTo }, ... ],
 *   current: name of the current text style }
 */
TextStyleSettings.loadModel = function(document) {
    var model = { styles: [], current: document.getCurrentTextStyleName() };
    var ids = document.queryAllTextStyles();
    for (var i=0; i<ids.length; i++) {
        var style = document.queryTextStyleDirect(ids[i]);
        if (isNull(style)) {
            continue;
        }
        model.styles.push({
            id: style.getId(),
            name: style.getName(),
            fontName: style.getFontName(),
            bold: style.isBold(),
            italic: style.isItalic(),
            textHeight: style.getTextHeight(),
            widthFactor: style.getWidthFactor(),
            backward: style.isBackward(),
            upsideDown: style.isUpsideDown(),
            removed: false,
            reassignTo: undefined
        });
    }
    TextStyleSettings.sortModel(model);
    return model;
};

/**
 * Sorts the styles of the model by name, Standard first.
 */
TextStyleSettings.sortModel = function(model) {
    model.styles.sort(function(a, b) {
        var sa = RTextStyle.isStandardName(a.name);
        var sb = RTextStyle.isStandardName(b.name);
        if (sa!==sb) {
            return sa ? -1 : 1;
        }
        return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
};

/**
 * \return Style with the given name (case insensitive) that is not removed
 * or undefined.
 */
TextStyleSettings.findStyle = function(model, name) {
    if (isNull(name)) {
        return undefined;
    }
    for (var i=0; i<model.styles.length; i++) {
        var s = model.styles[i];
        if (!s.removed && s.name.toLowerCase()===name.toLowerCase()) {
            return s;
        }
    }
    return undefined;
};

/**
 * \return Empty string if the given name can be used for a new style or
 * for renaming the given style (optional) or an error message.
 */
TextStyleSettings.checkName = function(model, name, style) {
    if (isNull(name) || name.trim().length===0) {
        return qsTr("The name of a text style cannot be empty.");
    }
    if (!RTextStyle.isValidName(name)) {
        return qsTr("The name \"%1\" contains characters that are not allowed in text style names.").arg(name);
    }
    var existing = TextStyleSettings.findStyle(model, name);
    if (!isNull(existing) && existing!==style) {
        return qsTr("A text style with the name \"%1\" already exists.").arg(existing.name);
    }
    return "";
};

/**
 * Adds a copy of the given style with the given name to the model.
 * \return The new style or undefined if the name is not valid.
 */
TextStyleSettings.addStyle = function(model, name, template) {
    name = name.trim();
    if (TextStyleSettings.checkName(model, name).length!==0) {
        return undefined;
    }
    var style = {
        id: RObject.INVALID_ID,
        name: name,
        fontName: isNull(template) ? "Standard" : template.fontName,
        bold: isNull(template) ? false : template.bold,
        italic: isNull(template) ? false : template.italic,
        textHeight: isNull(template) ? 0.0 : template.textHeight,
        widthFactor: isNull(template) ? 1.0 : template.widthFactor,
        backward: isNull(template) ? false : template.backward,
        upsideDown: isNull(template) ? false : template.upsideDown,
        removed: false,
        reassignTo: undefined
    };
    model.styles.push(style);
    TextStyleSettings.sortModel(model);
    return style;
};

/**
 * Renames the given style of the model.
 * \return true on success, false if the name is not valid or the style is
 * the style Standard.
 */
TextStyleSettings.renameStyle = function(model, style, name) {
    name = name.trim();
    if (RTextStyle.isStandardName(style.name)) {
        return false;
    }
    if (TextStyleSettings.checkName(model, name, style).length!==0) {
        return false;
    }
    if (model.current.toLowerCase()===style.name.toLowerCase()) {
        model.current = name;
    }
    // styles that were removed earlier with their texts reassigned to this style:
    for (var i=0; i<model.styles.length; i++) {
        var s = model.styles[i];
        if (s.removed && !isNull(s.reassignTo) && s.reassignTo.toLowerCase()===style.name.toLowerCase()) {
            s.reassignTo = name;
        }
    }
    style.name = name;
    TextStyleSettings.sortModel(model);
    return true;
};

/**
 * Removes the given style from the model.
 *
 * \param reassignTo Name of the style the texts of the removed style are
 * assigned to or undefined to turn them into custom texts.
 * \return true on success, false for the style Standard.
 */
TextStyleSettings.removeStyle = function(model, style, reassignTo) {
    if (RTextStyle.isStandardName(style.name)) {
        return false;
    }
    var target = TextStyleSettings.findStyle(model, reassignTo);
    if (target===style) {
        target = undefined;
    }
    style.removed = true;
    style.reassignTo = isNull(target) ? undefined : target.name;

    // texts that were reassigned to this style earlier follow:
    for (var i=0; i<model.styles.length; i++) {
        var s = model.styles[i];
        if (s!==style && s.removed && !isNull(s.reassignTo) && s.reassignTo.toLowerCase()===style.name.toLowerCase()) {
            s.reassignTo = style.reassignTo;
        }
    }

    if (model.current.toLowerCase()===style.name.toLowerCase()) {
        model.current = isNull(target) ? RTextStyle.getStandardName() : target.name;
    }
    return true;
};

/**
 * \return Number of text entities in the document that use the given style
 * of the model, including those reassigned to it from styles removed earlier.
 */
TextStyleSettings.countEntities = function(document, model, style) {
    var ret = 0;
    if (style.id!==RObject.INVALID_ID) {
        ret += document.queryTextStyleEntities(style.id).length;
    }
    for (var i=0; i<model.styles.length; i++) {
        var s = model.styles[i];
        if (s!==style && s.removed && s.id!==RObject.INVALID_ID &&
            !isNull(s.reassignTo) && s.reassignTo.toLowerCase()===style.name.toLowerCase()) {
            ret += document.queryTextStyleEntities(s.id).length;
        }
    }
    return ret;
};

TextStyleSettings.fuzzyEqual = function(a, b) {
    return Math.abs(a-b) < 1.0e-9;
};

/**
 * Copies the values of the given style of the model to the given RTextStyle.
 * \return true if the RTextStyle has been changed.
 */
TextStyleSettings.updateTextStyle = function(textStyle, style) {
    var changed = false;
    if (textStyle.getName()!==style.name) {
        textStyle.setName(style.name);
        changed = true;
    }
    if (textStyle.getFontName().toLowerCase()!==style.fontName.toLowerCase()) {
        // also resets the font file:
        textStyle.setFontName(style.fontName);
        textStyle.setFontFile("");
        changed = true;
    }
    if (textStyle.isBold()!==style.bold) {
        textStyle.setBold(style.bold);
        changed = true;
    }
    if (textStyle.isItalic()!==style.italic) {
        textStyle.setItalic(style.italic);
        changed = true;
    }
    if (!TextStyleSettings.fuzzyEqual(textStyle.getTextHeight(), style.textHeight)) {
        textStyle.setTextHeight(style.textHeight);
        changed = true;
    }
    if (!TextStyleSettings.fuzzyEqual(textStyle.getWidthFactor(), style.widthFactor)) {
        textStyle.setWidthFactor(style.widthFactor);
        changed = true;
    }
    if (textStyle.isBackward()!==style.backward) {
        textStyle.setBackward(style.backward);
        changed = true;
    }
    if (textStyle.isUpsideDown()!==style.upsideDown) {
        textStyle.setUpsideDown(style.upsideDown);
        changed = true;
    }
    return changed;
};

/**
 * Applies the given model to the given document as part of the given
 * transaction: adds, changes and removes text styles, updates the texts
 * that follow a changed style, reassigns the texts of removed styles and
 * sets the current text style.
 */
TextStyleSettings.applyModel = function(document, model, transaction) {
    var i, k, style, textStyle, ids, entity;

    // removed styles first, so that their names are free for renamed and
    // new styles. Their texts are reassigned at the end, when all styles
    // exist:
    var reassign = [];
    for (i=0; i<model.styles.length; i++) {
        style = model.styles[i];
        if (!style.removed || style.id===RObject.INVALID_ID) {
            continue;
        }
        if (!isNull(document.queryTextStyleDirect(style.id))) {
            reassign.push({ ids: document.queryTextStyleEntities(style.id), reassignTo: style.reassignTo });
            transaction.deleteObject(style.id);
        }
        style.id = RObject.INVALID_ID;
    }

    // styles that are renamed to the name another style still has in the
    // document (names swapped or rotated) get a temporary name first:
    var conflicts = [];
    for (i=0; i<model.styles.length; i++) {
        style = model.styles[i];
        if (style.removed || style.id===RObject.INVALID_ID) {
            continue;
        }
        var otherId = document.getTextStyleId(style.name);
        if (otherId!==RObject.INVALID_ID && otherId!==style.id) {
            conflicts.push(style.id);
        }
    }
    for (i=0; i<conflicts.length; i++) {
        textStyle = document.queryTextStyle(conflicts[i]);
        if (!isNull(textStyle)) {
            textStyle.setName("_renaming_text_style_" + conflicts[i]);
            transaction.addObject(textStyle);
        }
    }

    // changed and renamed styles:
    for (i=0; i<model.styles.length; i++) {
        style = model.styles[i];
        if (style.removed || style.id===RObject.INVALID_ID) {
            continue;
        }
        var oldTextStyle = document.queryTextStyle(style.id);
        textStyle = document.queryTextStyle(style.id);
        if (isNull(textStyle)) {
            // style was removed from the document in the meantime, add it again:
            style.id = RObject.INVALID_ID;
            continue;
        }
        if (!TextStyleSettings.updateTextStyle(textStyle, style)) {
            continue;
        }

        // texts follow the style in the values in which they matched it:
        ids = document.queryTextStyleEntities(style.id);
        for (k=0; k<ids.length; k++) {
            entity = document.queryEntity(ids[k]);
            if (isNull(entity)) {
                continue;
            }
            if (entity.updateFromTextStyle(oldTextStyle, textStyle)) {
                transaction.addObject(entity, false);
            }
        }

        transaction.addObject(textStyle);
    }

    // new styles:
    for (i=0; i<model.styles.length; i++) {
        style = model.styles[i];
        if (style.removed || style.id!==RObject.INVALID_ID) {
            continue;
        }
        textStyle = new RTextStyle(document, style.name);
        TextStyleSettings.updateTextStyle(textStyle, style);
        transaction.addObject(textStyle);
        style.id = document.getTextStyleId(style.name);
    }

    // texts of removed styles keep their values, only the reference changes:
    for (i=0; i<reassign.length; i++) {
        var targetId = RObject.INVALID_ID;
        if (!isNull(reassign[i].reassignTo)) {
            targetId = document.getTextStyleId(reassign[i].reassignTo);
        }
        ids = reassign[i].ids;
        for (k=0; k<ids.length; k++) {
            entity = document.queryEntity(ids[k]);
            if (isNull(entity)) {
                continue;
            }
            entity.setTextStyleId(targetId);
            transaction.addObject(entity, false);
        }
    }

    if (!document.hasTextStyle(model.current)) {
        model.current = RTextStyle.getStandardName();
    }
    if (document.getCurrentTextStyleName().toLowerCase()!==model.current.toLowerCase()) {
        document.setCurrentTextStyle(model.current, transaction);
    }
};

/**
 * \return Label for the given style in the style combo box.
 */
TextStyleSettings.getStyleLabel = function(model, style) {
    if (model.current.toLowerCase()===style.name.toLowerCase()) {
        return qsTr("%1 (current)").arg(style.name);
    }
    return style.name;
};

TextStyleSettings.isCadFont = function(fontName) {
    return RFontList.isCadFont(fontName, "");
};

/**
 * Stores the values shown in the widgets in the style that is shown.
 */
TextStyleSettings.widgetsToStyle = function(pageWidget) {
    var style = pageWidget.shownStyle;
    if (isNull(style) || pageWidget.updating===true) {
        return;
    }
    var widgets = getWidgets(pageWidget);

    style.fontName = widgets["Font"].currentText;
    if (TextStyleSettings.isCadFont(style.fontName)) {
        style.bold = false;
        style.italic = false;
    }
    else {
        var format = widgets["Format"].currentIndex;
        style.bold = (format===1 || format===3);
        style.italic = (format===2 || format===3);
    }

    var v = widgets["Height"].getValue();
    if (isNumber(v) && v>=0.0) {
        style.textHeight = v;
    }
    v = widgets["WidthFactor"].getValue();
    if (isNumber(v) && v>0.0) {
        style.widthFactor = v;
    }
    style.backward = widgets["Backwards"].checked;
    style.upsideDown = widgets["UpsideDown"].checked;
};

/**
 * Shows the values of the given style in the widgets.
 */
TextStyleSettings.styleToWidgets = function(pageWidget, style) {
    var widgets = getWidgets(pageWidget);
    pageWidget.updating = true;
    pageWidget.shownStyle = style;

    activateFont(widgets["Font"], style.fontName);
    var cadFont = TextStyleSettings.isCadFont(style.fontName);
    widgets["Format"].currentIndex = cadFont ? 0 : (style.bold ? 1 : 0) + (style.italic ? 2 : 0);
    widgets["Format"].enabled = !cadFont;
    widgets["Height"].setValue(style.textHeight);
    widgets["WidthFactor"].setValue(style.widthFactor);
    widgets["Backwards"].checked = style.backward;
    widgets["UpsideDown"].checked = style.upsideDown;

    var standard = RTextStyle.isStandardName(style.name);
    var current = pageWidget.model.current.toLowerCase()===style.name.toLowerCase();
    widgets["Rename"].enabled = !standard;
    widgets["Delete"].enabled = !standard;
    widgets["Activate"].enabled = !current;

    pageWidget.updating = false;
};

/**
 * Fills the style combo box from the model and shows the style with the
 * given name (or the current style).
 */
TextStyleSettings.updateStyleCombo = function(pageWidget, name) {
    var widgets = getWidgets(pageWidget);
    var model = pageWidget.model;
    var combo = widgets["StyleName"];

    var style = TextStyleSettings.findStyle(model, name);
    if (isNull(style)) {
        style = TextStyleSettings.findStyle(model, model.current);
    }
    if (isNull(style)) {
        style = TextStyleSettings.findStyle(model, RTextStyle.getStandardName());
    }

    pageWidget.updating = true;
    combo.clear();
    var index = 0;
    for (var i=0; i<model.styles.length; i++) {
        var s = model.styles[i];
        if (s.removed) {
            continue;
        }
        if (s===style) {
            index = combo.count;
        }
        combo.addItem(TextStyleSettings.getStyleLabel(model, s), s.name);
    }
    combo.currentIndex = index;
    pageWidget.updating = false;

    if (!isNull(style)) {
        TextStyleSettings.styleToWidgets(pageWidget, style);
    }
};

/**
 * Asks the user for the name of a text style.
 * \return The name or undefined if the dialog was canceled.
 */
TextStyleSettings.askForName = function(pageWidget, title, name, style) {
    var model = pageWidget.model;
    do {
        var dialog = new QInputDialog(pageWidget);
        dialog.setInputMode(QInputDialog.TextInput);
        dialog.setWindowTitle(title);
        dialog.setLabelText(qsTr("Name:"));
        dialog.setTextValue(name);
        if (!dialog.exec()) {
            destr(dialog);
            return undefined;
        }
        name = dialog.textValue().trim();
        destr(dialog);

        var msg = TextStyleSettings.checkName(model, name, style);
        if (msg.length===0) {
            return name;
        }
        QMessageBox.warning(pageWidget, title, msg);
    } while (true);
};

/**
 * Asks the user what the texts of the given style are reassigned to.
 * \return { reassignTo: name or undefined for custom } or undefined if the
 * dialog was canceled.
 */
TextStyleSettings.askForReassignment = function(pageWidget, document, style) {
    var model = pageWidget.model;
    var count = TextStyleSettings.countEntities(document, model, style);
    var current = model.current.toLowerCase()===style.name.toLowerCase();
    if (count===0 && !current) {
        return { reassignTo: undefined };
    }

    var dialog = new QDialog(pageWidget);
    dialog.setWindowTitle(qsTr("Delete Text Style"));
    var layout = new QVBoxLayout();
    dialog.setLayout(layout);

    var msg = qsTr("The text style \"%1\" is used by %2 text(s).").arg(style.name).arg(count);
    if (current) {
        msg += "\n" + qsTr("It is the current text style.");
    }
    msg += "\n\n" + qsTr("The texts keep their appearance and are assigned to:");
    var label = new QLabel(msg, dialog);
    label.wordWrap = true;
    layout.addWidget(label, 0, Qt.AlignLeft);

    var combo = new QComboBox(dialog);
    combo.addItem(RTextBasedEntity.getCustomTextStyleLabel(), "");
    for (var i=0; i<model.styles.length; i++) {
        var s = model.styles[i];
        if (s.removed || s===style) {
            continue;
        }
        combo.addItem(s.name, s.name);
    }
    layout.addWidget(combo, 0, Qt.AlignLeft);

    var buttonBox = new QDialogButtonBox(dialog);
    buttonBox.addButton(qsTr("Delete"), QDialogButtonBox.AcceptRole);
    buttonBox.addButton(QDialogButtonBox.Cancel);
    buttonBox.accepted.connect(dialog, "accept");
    buttonBox.rejected.connect(dialog, "reject");
    layout.addWidget(buttonBox, 0, Qt.AlignRight);

    var ret = undefined;
    if (dialog.exec()) {
        ret = { reassignTo: combo.currentIndex===0 ? undefined : combo.itemData(combo.currentIndex) };
    }
    destr(dialog);
    return ret;
};

TextStyleSettings.initPreferences = function(pageWidget, calledByPrefDialog, document, preferencesAction) {
    if (isNull(document)) {
        return;
    }

    var widgets = getWidgets(pageWidget);

    // widgets of this page are not stored as settings of the document:
    var names = [ "StyleName", "Font", "Format", "Height", "WidthFactor", "Backwards", "UpsideDown" ];
    for (var i=0; i<names.length; i++) {
        widgets[names[i]].setProperty("Loaded", true);
        widgets[names[i]].setProperty("Saved", true);
    }

    widgets["Format"].addItem(qsTr("Normal"));
    widgets["Format"].addItem(qsTr("Bold"));
    widgets["Format"].addItem(qsTr("Italic"));
    widgets["Format"].addItem(qsTr("Bold Italic"));

    initFontComboBox(widgets["Font"]);

    pageWidget.model = TextStyleSettings.loadModel(document);
    pageWidget.shownStyle = undefined;
    pageWidget.updating = false;
    TextStyleSettings.updateStyleCombo(pageWidget, pageWidget.model.current);

    var changed = function() {
        if (pageWidget.updating===true) {
            return;
        }
        TextStyleSettings.widgetsToStyle(pageWidget);
        pageWidget.setProperty("hasChanged", true);
        var style = pageWidget.shownStyle;
        if (!isNull(style)) {
            widgets["Format"].enabled = !TextStyleSettings.isCadFont(style.fontName);
        }
    };

    widgets["Font"].editTextChanged.connect(changed);
    widgets["Font"]["currentIndexChanged(int)"].connect(changed);
    widgets["Format"]["currentIndexChanged(int)"].connect(changed);
    widgets["Height"].valueChanged.connect(changed);
    widgets["WidthFactor"].valueChanged.connect(changed);
    widgets["Backwards"].toggled.connect(changed);
    widgets["UpsideDown"].toggled.connect(changed);

    widgets["StyleName"]["currentIndexChanged(int)"].connect(function(index) {
        if (pageWidget.updating===true || index<0) {
            return;
        }
        // values of the style shown before are in the model already:
        var style = TextStyleSettings.findStyle(pageWidget.model, widgets["StyleName"].itemData(index));
        if (!isNull(style)) {
            TextStyleSettings.styleToWidgets(pageWidget, style);
        }
    });

    widgets["New"].clicked.connect(function() {
        var template = pageWidget.shownStyle;
        var name = TextStyleSettings.askForName(pageWidget, qsTr("New Text Style"), "", undefined);
        if (isNull(name)) {
            return;
        }
        var style = TextStyleSettings.addStyle(pageWidget.model, name, template);
        if (isNull(style)) {
            return;
        }
        pageWidget.setProperty("hasChanged", true);
        TextStyleSettings.updateStyleCombo(pageWidget, style.name);
    });

    widgets["Rename"].clicked.connect(function() {
        var style = pageWidget.shownStyle;
        if (isNull(style)) {
            return;
        }
        var name = TextStyleSettings.askForName(pageWidget, qsTr("Rename Text Style"), style.name, style);
        if (isNull(name) || !TextStyleSettings.renameStyle(pageWidget.model, style, name)) {
            return;
        }
        pageWidget.setProperty("hasChanged", true);
        TextStyleSettings.updateStyleCombo(pageWidget, style.name);
    });

    widgets["Delete"].clicked.connect(function() {
        var style = pageWidget.shownStyle;
        if (isNull(style)) {
            return;
        }
        var ret = TextStyleSettings.askForReassignment(pageWidget, document, style);
        if (isNull(ret) || !TextStyleSettings.removeStyle(pageWidget.model, style, ret.reassignTo)) {
            return;
        }
        pageWidget.setProperty("hasChanged", true);
        TextStyleSettings.updateStyleCombo(pageWidget, ret.reassignTo);
    });

    widgets["Activate"].clicked.connect(function() {
        var style = pageWidget.shownStyle;
        if (isNull(style)) {
            return;
        }
        pageWidget.model.current = style.name;
        pageWidget.setProperty("hasChanged", true);
        TextStyleSettings.updateStyleCombo(pageWidget, style.name);
    });
};

TextStyleSettings.savePreferences = function(pageWidget, calledByPrefDialog, document, transaction) {
    if (isNull(document) || isNull(pageWidget.model)) {
        return;
    }

    TextStyleSettings.widgetsToStyle(pageWidget);
    var shown = isNull(pageWidget.shownStyle) ? undefined : pageWidget.shownStyle.name;
    TextStyleSettings.applyModel(document, pageWidget.model, transaction);

    // the dialog might stay open (Apply): continue with the new state of
    // the document, IDs of new styles are only known after the transaction:
    var model = pageWidget.model;
    for (var i=model.styles.length-1; i>=0; i--) {
        if (model.styles[i].removed) {
            model.styles.splice(i, 1);
        }
    }
    pageWidget.needsReload = true;
    pageWidget.shownName = shown;
};

TextStyleSettings.applyPreferences = function(document, mdiChild, pageWidget) {
    if (isNull(document) || isNull(pageWidget) || pageWidget.needsReload!==true) {
        return;
    }
    // transaction has ended, reload model with the IDs of new styles:
    pageWidget.needsReload = false;
    pageWidget.model = TextStyleSettings.loadModel(document);
    TextStyleSettings.updateStyleCombo(pageWidget, pageWidget.shownName);
};
