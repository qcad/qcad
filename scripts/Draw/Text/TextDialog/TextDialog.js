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

include("scripts/library.js");
include("scripts/map.js");
include("scripts/WidgetFactory.js");
include("CharacterMapDialog.js");

/**
 * \class SymbolMenuData
 * \brief Helper class for symbol popup menu.
 * \ingroup ecma_draw_text
 */
function SymbolMenuData(textWidget, data) {
    this.textWidget = textWidget;
    this.data = data;
}

SymbolMenuData.prototype.triggered = function() {
    var cursor = this.textWidget.textCursor();
    cursor.insertText(this.data);
};


/**
 * \class TextDialog
 * \brief Text creation or editing dialog.
 * \ingroup ecma_draw_text
 */
function TextDialog(mode) {
    if (isNull(mode)) {
        mode = TextDialog.Mode.Text;
    }
    this.mode = mode;

    this.dialog = undefined;

    this.textEdit = undefined;
    this.sourceEdit = undefined;

    this.actionTextBold = undefined;
    this.actionTextItalic = undefined;
    this.actionTextUnderline = undefined;
    this.actionTextStrikethrough = undefined;
    this.actionTextOverline = undefined;

    this.actionSubscript = undefined;
    this.actionSuperscript = undefined;

    this.actionTextColor = undefined;
    //this.actionZoomIn = undefined;
    //this.actionZoomOut = undefined;
    
    this.actionTextSymbol = undefined;

    this.actionUndo = undefined;
    this.actionRedo = undefined;

    this.actionCut = undefined;
    this.actionCopy = undefined;
    this.actionPaste = undefined;
    this.actionPastePlain = undefined;

    this.actionOk = undefined;

    this.comboFont = undefined;
    this.comboSize = undefined;

    // display text in text edit with this factor, compared to drawing unit:
    this.fontHeightFactor = 10.0;

    this.mainFont = undefined;
    this.initialColor = new RColor();
}

TextDialog.prototype = {};
TextDialog.basePath = includeBasePath;
// text style preferences and dialog of QCAD Professional:
TextDialog.textStyleSettingsPath = "scripts/Pro/Edit/DrawingPreferences/TextStyleSettings";

TextDialog.Mode = {
    Text : 0,
    Attribute : 1,
    AttributeDefinition : 2
};

TextDialog.prototype.setMode = function(mode) {
    this.mode = mode;
};

/**
 * Fills the given combo box with the entry "Custom" (no text style) and the
 * text styles of the current document.
 */
TextDialog.prototype.initStyleComboBox = function(comboBox) {
    this.document = EAction.getDocument();

    comboBox.clear();
    comboBox.addItem(RTextBasedEntity.getCustomTextStyleLabel(), RObject.INVALID_ID);
    if (isNull(this.document)) {
        return;
    }

    var names = this.document.getTextStyleNames();
    names.sort(function(a, b) {
        var sa = RTextStyle.isStandardName(a);
        var sb = RTextStyle.isStandardName(b);
        if (sa!==sb) {
            return sa ? -1 : 1;
        }
        return a.toLowerCase().localeCompare(b.toLowerCase());
    });
    for (var i=0; i<names.length; i++) {
        comboBox.addItem(names[i], this.document.getTextStyleId(names[i]));
    }
};

/**
 * Shows the text style with the given ID in the given combo box or "Custom"
 * if there is no such text style.
 */
TextDialog.prototype.activateStyle = function(comboBox, textStyleId) {
    var index = 0;
    if (textStyleId!==RObject.INVALID_ID) {
        index = comboBox.findData(textStyleId);
        if (index<0) {
            index = 0;
        }
    }
    comboBox.currentIndex = index;
};

/**
 * \return ID of the text style chosen in the given combo box or
 * RObject.INVALID_ID for "Custom".
 */
TextDialog.prototype.getStyleId = function(comboBox) {
    if (comboBox.currentIndex<=0) {
        return RObject.INVALID_ID;
    }
    var id = comboBox.itemData(comboBox.currentIndex);
    if (!isNumber(id)) {
        return RObject.INVALID_ID;
    }
    return id;
};

/**
 * Called when the user chooses a text style: shows the font, the format
 * and the height (if fixed) of the text style. "Custom" leaves the values
 * as they are.
 */
TextDialog.prototype.mainStyleActivated = function(index) {
    var comboMainStyle = this.dialog.findChild("MainStyle");
    var textStyleId = this.getStyleId(comboMainStyle);
    if (textStyleId===RObject.INVALID_ID || isNull(this.document)) {
        return;
    }
    var textStyle = this.document.queryTextStyle(textStyleId);
    if (isNull(textStyle)) {
        return;
    }

    // don't switch to "Custom" while the values are filled in:
    var enabled = this.mainStyleUpdateEnabled;
    this.mainStyleUpdateEnabled = false;
    activateFont(this.dialog.findChild("MainFont"), textStyle.getFontName());
    this.dialog.findChild("MainBold").checked = textStyle.isBold();
    this.dialog.findChild("MainItalic").checked = textStyle.isItalic();
    if (textStyle.hasFixedTextHeight()) {
        this.dialog.findChild("MainHeight").setValue(textStyle.getTextHeight());
    }
    this.dialog.findChild("MainXScale").setValue(textStyle.getWidthFactor());
    this.mainStyleUpdateEnabled = enabled;
};

/**
 * Called when the user clicks the button to add a text style: shows a dialog
 * to create a new text style, preset with the main font settings of this
 * dialog. The new text style is added to the drawing and chosen for the
 * text.
 */
TextDialog.prototype.addMainStyle = function() {
    if (!hasTextStyleSupport() || isNull(this.document)) {
        return;
    }

    // text style dialog of QCAD Professional:
    include(TextDialog.textStyleSettingsPath + "/TextStyleSettings.js");
    if (typeof(TextStyleSettings)==="undefined" || !isFunction(TextStyleSettings.createTextStyle)) {
        return;
    }

    var defaults = {
        fontName: this.dialog.findChild("MainFont").currentText,
        bold: this.dialog.findChild("MainBold").checked,
        italic: this.dialog.findChild("MainItalic").checked,
        textHeight: this.dialog.findChild("MainHeight").getValue(),
        widthFactor: this.dialog.findChild("MainXScale").getValue()
    };

    var textStyleId = TextStyleSettings.createTextStyle(this.dialog, this.document, defaults);
    if (textStyleId===RObject.INVALID_ID) {
        return;
    }

    // list the new text style, choose it and show its values:
    var comboMainStyle = this.dialog.findChild("MainStyle");
    this.initStyleComboBox(comboMainStyle);
    this.activateStyle(comboMainStyle, textStyleId);
    this.mainStyleActivated(comboMainStyle.currentIndex);
};

/**
 * Called when the user changes the main font, its format, the height or
 * the x-scale:
 * switches the text style to "Custom" if the values are no longer those of
 * the chosen text style.
 */
TextDialog.prototype.updateMainStyle = function() {
    if (this.mainStyleUpdateEnabled!==true || isNull(this.dialog)) {
        return;
    }
    var comboMainStyle = this.dialog.findChild("MainStyle");
    var textStyleId = this.getStyleId(comboMainStyle);
    if (textStyleId===RObject.INVALID_ID || isNull(this.document)) {
        return;
    }
    var textStyle = this.document.queryTextStyle(textStyleId);
    if (isNull(textStyle)) {
        return;
    }

    var fontName = this.dialog.findChild("MainFont").currentFont.family();
    var deviates = fontName.toLowerCase()!==textStyle.getFontName().toLowerCase() ||
            this.dialog.findChild("MainBold").checked!==textStyle.isBold() ||
            this.dialog.findChild("MainItalic").checked!==textStyle.isItalic();
    if (!deviates && textStyle.hasFixedTextHeight()) {
        var height = this.dialog.findChild("MainHeight").getValue();
        deviates = !isNumber(height) || Math.abs(height-textStyle.getTextHeight())>1.0e-9;
    }
    if (!deviates) {
        var xScale = this.dialog.findChild("MainXScale").getValue();
        deviates = !isNumber(xScale) || Math.abs(xScale-textStyle.getWidthFactor())>1.0e-9;
    }
    if (deviates) {
        comboMainStyle.currentIndex = 0;
    }
};

TextDialog.prototype.getTextDocument = function() {
    return this.textEdit.document;
};

TextDialog.prototype.getSourceDocument = function() {
    return this.sourceEdit.document();
};


TextDialog.prototype.show =  function(textDataIn) {
    if (!isNull(textDataIn)) {
        if (isOfType(textDataIn, RAttributeData)) {
            this.mode = TextDialog.Mode.Attribute;
        }
        else if (isOfType(textDataIn, RAttributeDefinitionData)) {
            this.mode = TextDialog.Mode.AttributeDefinition;
        }
        else {
            this.mode = TextDialog.Mode.Text;
        }
    }

    this.dialog = WidgetFactory.createDialog(TextDialog.basePath, "TextDialog.ui", EAction.getMainWindow());

    this.actionOk = new QAction(this.dialog);
    this.actionOk.shortcut = new QKeySequence("Ctrl+Return");
    this.actionOk.triggered.connect(this.dialog, this.dialog.accept);
    this.dialog.addAction(this.actionOk);

    // initialize dialog controls:
    this.textEdit = this.dialog.findChild("Text");
    if (RSettings.hasDarkGuiBackground()) {
        // text area has a bright background in dark mode (see fixHtml):
        // text cursor is drawn in palette text color, use black for contrast:
        var p = this.textEdit.palette;
        p.setColor(QPalette.Text, new QColor(Qt.black));
        this.textEdit.palette = p;
    }
    this.sourceEdit = this.dialog.findChild("Source");
    this.tabWidget = this.dialog.findChild("TabWidget");

    // var self = this;
    // this.textEdit.textChanged.connect(function() {
    //     qDebug("\n\nhtml: " + self.textEdit.html + "\n\n");
    // });

    // main font combo box:
    var comboMainFont = this.dialog.findChild("MainFont");
    var comboFont = this.dialog.findChild("Font");

    initFontComboBox(comboMainFont);
    initFontComboBox(comboFont);

    comboMainFont.currentFontChanged.connect(this, this.mainFontChanged);

    // text style: "Custom" (no text style) or one of the text styles of the document:
    var comboMainStyle = this.dialog.findChild("MainStyle");
    // state is not handled by WidgetFactory:
    comboMainStyle.setProperty("Loaded", true);
    comboMainStyle.setProperty("Saved", true);
    this.initStyleComboBox(comboMainStyle);
    // text styles not available: style controls are not shown, new texts
    // are custom texts, existing texts keep their style unless their font,
    // format, height or x-scale is changed:
    var textStyleSupport = hasTextStyleSupport();
    var buttonMainStyleAdd = this.dialog.findChild("MainStyleAdd");
    if (!textStyleSupport) {
        comboMainStyle.hide();
        this.dialog.findChild("MainStyleLabel").hide();
        buttonMainStyleAdd.hide();
    }
    else {
        var addIcon = autoIconPath(TextDialog.textStyleSettingsPath + "/AddTextStyle.svg");
        if (!isNull(addIcon) && addIcon.length!==0 && new QFileInfo(addIcon).exists()) {
            buttonMainStyleAdd.icon = new QIcon(addIcon);
        }
        buttonMainStyleAdd.clicked.connect(this, this.addMainStyle);
    }
    comboMainStyle["activated(int)"].connect(this, this.mainStyleActivated);

    // main font height:
    var editMainHeight = this.dialog.findChild("MainHeight");
    editMainHeight.valueChanged.connect(this, this.mainFontChanged);

    // main font x-scale (width factor):
    var editMainXScale = this.dialog.findChild("MainXScale");
    editMainXScale.valueChanged.connect(this, this.updateMainStyle);
    if (!textStyleSupport) {
        // x-scale is not offered without text styles: new texts are not
        // scaled, existing texts keep their x-scale:
        editMainXScale.hide();
        this.dialog.findChild("MainXScaleLabel").hide();
    }

    // main font bold:
    var checkMainBold = this.dialog.findChild("MainBold");
    checkMainBold.toggled.connect(this, this.mainFontChanged);

    // main font italic:
    var checkMainItalic = this.dialog.findChild("MainItalic");
    checkMainItalic.toggled.connect(this, this.mainFontChanged);

    // default line spacing:
    //var checkBoxDefaultLineSpacing = this.dialog.findChild("DefaultLineSpacing");
    //checkBoxDefaultLineSpacing.toggled.connect(this, this.useDefaultLineSpacing);

    // line spacing:
    var editLineSpacingFactor = this.dialog.findChild("LineSpacingFactor");

    // angle:
    var editAngle = this.dialog.findChild("Angle");

    /*
    var buttonNew = this.dialog.findChild("New");
    buttonNew.clicked.connect(this.textEdit, this.textEdit.clear);
    var buttonOpen = this.dialog.findChild("Open");
    var buttonSaveAs = this.dialog.findChild("SaveAs");
    */

    this.setupEditActions();
    this.setupTextActions();

    // update status buttons bold / italic / underline:
    this.textEdit.currentCharFormatChanged.connect(this, this.currentCharFormatChanged);
    this.textEdit.cursorPositionChanged.connect(this, this.cursorPositionChanged);

    var td = this.getTextDocument();
    td.undoAvailable.connect(this.actionUndo, this.actionUndo.setEnabled);
    td.redoAvailable.connect(this.actionRedo, this.actionRedo.setEnabled);

    this.actionUndo.setEnabled(td.isUndoAvailable());
    this.actionRedo.setEnabled(td.isRedoAvailable());

    this.actionUndo.triggered.connect(this.textEdit, this.textEdit.undo);
    this.actionRedo.triggered.connect(this.textEdit, this.textEdit.redo);

    this.actionCut.setEnabled(false);
    this.actionCopy.setEnabled(false);

    this.actionCut.triggered.connect(this.textEdit, this.textEdit.cut);
    this.actionCopy.triggered.connect(this.textEdit, this.textEdit.copy);
    this.actionPaste.triggered.connect(this.textEdit, this.textEdit.paste);

    this.textEdit.copyAvailable.connect(this.actionCut, this.actionCut.setEnabled);
    this.textEdit.copyAvailable.connect(this.actionCopy, this.actionCopy.setEnabled);

    this.initContextMenu(this.textEdit);
    this.initContextMenu(this.sourceEdit);
    this.updateSpellCheck();

    var cbSimpleText = this.dialog.findChild("SimpleText");
    cbSimpleText.toggled.connect(this, this.simpleTextToggled);

    var buttonTopLeft = this.dialog.findChild("AlignTopLeft");
    var buttonTopCenter = this.dialog.findChild("AlignTopCenter");
    var buttonTopRight = this.dialog.findChild("AlignTopRight");
    var buttonMiddleLeft = this.dialog.findChild("AlignMiddleLeft");
    var buttonMiddleCenter = this.dialog.findChild("AlignMiddleCenter");
    var buttonMiddleRight = this.dialog.findChild("AlignMiddleRight");
    var buttonBaseLeft = this.dialog.findChild("AlignBaseLeft");
    var buttonBaseCenter = this.dialog.findChild("AlignBaseCenter");
    var buttonBaseRight = this.dialog.findChild("AlignBaseRight");
    var buttonBottomLeft = this.dialog.findChild("AlignBottomLeft");
    var buttonBottomCenter = this.dialog.findChild("AlignBottomCenter");
    var buttonBottomRight = this.dialog.findChild("AlignBottomRight");

    getClipboard().dataChanged.connect(this, this.clipboardDataChanged);

    // change dialog into attribute / attribute definition dialog:
    if (this.mode === TextDialog.Mode.AttributeDefinition ||
        this.mode === TextDialog.Mode.Attribute) {

        this.dialog.findChild("Separator").visible = false;
        this.dialog.findChild("LineSpacingFactorLabel").visible = false;
        editLineSpacingFactor.visible = false;
        cbSimpleText.visible = false;
        this.tabWidget.removeTab(1);
        this.tabWidget.removeTab(0);
        this.dialog.resize(550,550);

        if (this.mode === TextDialog.Mode.AttributeDefinition) {
            this.dialog.windowTitle = entityTypeToString(RS.EntityAttributeDefinition, false);
        }
        else if (this.mode === TextDialog.Mode.Attribute) {
            this.dialog.windowTitle = entityTypeToString(RS.EntityAttribute, false);
        }
    }
    else {
        this.tabWidget.removeTab(2);
    }

    // sync rich text / source:
    this.tabWidget["currentChanged(int)"].connect(this, this.tabChanged);

    if (this.mode === TextDialog.Mode.AttributeDefinition) {
        this.dialog.findChild("ValueLabel").text = qsTr("Default value:");
    }

    // initialize dialog from given text data (textDataIn):
    if (!isNull(textDataIn)) {
        cbSimpleText.checked = textDataIn.isSimple();
        this.initialColor = textDataIn.getColor();
        this.activateStyle(comboMainStyle, textDataIn.getTextStyleId());
        activateFont(comboMainFont, textDataIn.getFontName());
        checkMainBold.checked = textDataIn.isBold();
        checkMainItalic.checked = textDataIn.isItalic();
        editMainHeight.setValue(textDataIn.getTextHeight());
        editMainXScale.setValue(textDataIn.getXScale());

        this.sourceEdit.setPlainText(textDataIn.getEscapedText());
        this.updateRichText(true);
        //qDebug("this.sourceEdit:", this.sourceEdit.plainText);
        if (textDataIn.getVAlign()==RS.VAlignTop) {
            if (textDataIn.getHAlign()==RS.HAlignLeft || textDataIn.getHAlign()==RS.HAlignFit || textDataIn.getHAlign()==RS.HAlignAlign) {
                buttonTopLeft.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignCenter) {
                buttonTopCenter.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignRight) {
                buttonTopRight.checked = true;
            }
        }
        else if (textDataIn.getVAlign()==RS.VAlignMiddle) {
            if (textDataIn.getHAlign()==RS.HAlignLeft || textDataIn.getHAlign()==RS.HAlignFit || textDataIn.getHAlign()==RS.HAlignAlign) {
                buttonMiddleLeft.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignCenter || textDataIn.getHAlign()==RS.HAlignMid) {
                buttonMiddleCenter.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignRight) {
                buttonMiddleRight.checked = true;
            }
        }
        else if (textDataIn.getVAlign()==RS.VAlignBase) {
            if (textDataIn.getHAlign()==RS.HAlignLeft || textDataIn.getHAlign()==RS.HAlignFit || textDataIn.getHAlign()==RS.HAlignAlign) {
                buttonBaseLeft.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignCenter) {
                buttonBaseCenter.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignRight) {
                buttonBaseRight.checked = true;
            }
        }
        else if (textDataIn.getVAlign()==RS.VAlignBottom) {
            if (textDataIn.getHAlign()==RS.HAlignLeft || textDataIn.getHAlign()==RS.HAlignFit || textDataIn.getHAlign()==RS.HAlignAlign) {
                buttonBottomLeft.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignCenter) {
                buttonBottomCenter.checked = true;
            }
            else if (textDataIn.getHAlign()==RS.HAlignRight) {
                buttonBottomRight.checked = true;
            }
        }

        editLineSpacingFactor.setValue(textDataIn.getLineSpacingFactor());
        editAngle.setValue(textDataIn.getAngle());

        // init values specific to attributes / attribute definitions:
        if (this.mode === TextDialog.Mode.Attribute ||
            this.mode === TextDialog.Mode.AttributeDefinition) {

            this.dialog.findChild("AttributeTag").text = textDataIn.getTag();
            this.dialog.findChild("AttributeValue").text = textDataIn.getText();

            if (this.mode === TextDialog.Mode.AttributeDefinition) {
                this.dialog.findChild("AttributePrompt").text = textDataIn.getPrompt();
            }
            else {
                this.dialog.findChild("AttributePrompt").visible = false;
                this.dialog.findChild("PromptLabel").visible = false;
                this.dialog.findChild("AttributeTag").enabled = false;
                this.dialog.findChild("AttributeValue").selectAll();
            }
        }
    }
    else {
        WidgetFactory.restoreState(this.dialog);

        cbSimpleText.checked = RSettings.getBoolValue("TextDialog/SimpleText", false);

        // restore widgets that are not supported by WidgetFactory:
        var mainFontName = RSettings.getStringValue("TextDialog/MainFont", "Arial");
        var mainFontIndex = comboMainFont.findText(mainFontName);
        if (mainFontIndex>0) {
            comboMainFont.currentIndex = mainFontIndex;
        }
        else {
            // font not found: use unknown font anyway:
            comboMainFont.currentText = mainFontName;
        }

        // restore the text style used for the last text, if the document
        // has a text style of that name. Otherwise the remembered settings
        // are used ("Custom"):
        var lastStyleName = RSettings.getStringValue("TextDialog/MainStyle", "");
        if (textStyleSupport && lastStyleName.length!==0 && !isNull(this.document) && this.document.hasTextStyle(lastStyleName)) {
            this.activateStyle(comboMainStyle, this.document.getTextStyleId(lastStyleName));
            this.mainStyleActivated(comboMainStyle.currentIndex);
        }

        this.sourceEdit.setPlainText(RSettings.getStringValue("TextDialog/Source", ""));
        this.updateRichText(true);

        var vAlignment = RSettings.getIntValue("TextDialog/VAlignment", RS.VAlignTop);
        var hAlignment = RSettings.getIntValue("TextDialog/HAlignment", RS.HAlignLeft);

        if (vAlignment==RS.VAlignTop) {
            if (hAlignment==RS.HAlignLeft || hAlignment==RS.HAlignFit || hAlignment==RS.HAlignAlign) {
                buttonTopLeft.checked = true;
            }
            else if (hAlignment==RS.HAlignCenter) {
                buttonTopCenter.checked = true;
            }
            else if (hAlignment==RS.HAlignRight) {
                buttonTopRight.checked = true;
            }
        }
        else if (vAlignment==RS.VAlignMiddle) {
            if (hAlignment==RS.HAlignLeft || hAlignment==RS.HAlignFit || hAlignment==RS.HAlignAlign) {
                buttonMiddleLeft.checked = true;
            }
            else if (hAlignment==RS.HAlignCenter) {
                buttonMiddleCenter.checked = true;
            }
            else if (hAlignment==RS.HAlignRight) {
                buttonMiddleRight.checked = true;
            }
        }
        else if (vAlignment==RS.VAlignBase) {
            if (hAlignment==RS.HAlignLeft || hAlignment==RS.HAlignFit || hAlignment==RS.HAlignAlign) {
                buttonBaseLeft.checked = true;
            }
            else if (hAlignment==RS.HAlignCenter) {
                buttonBaseCenter.checked = true;
            }
            else if (hAlignment==RS.HAlignRight) {
                buttonBaseRight.checked = true;
            }
        }
        else if (vAlignment==RS.VAlignBottom) {
            if (hAlignment==RS.HAlignLeft || hAlignment==RS.HAlignFit || hAlignment==RS.HAlignAlign) {
                buttonBottomLeft.checked = true;
            }
            else if (hAlignment==RS.HAlignCenter) {
                buttonBottomCenter.checked = true;
            }
            else if (hAlignment==RS.HAlignRight) {
                buttonBottomRight.checked = true;
            }
        }

        var di = EAction.getDocumentInterface();
        if (!isNull(di)) {
            // initial text color is current color (e.g. ByLayer, red, ..):
            this.initialColor = di.getCurrentColor();
        }
        else {
            // initial color is invalid (no document, never reached):
            this.initialColor = new RColor();
        }
    }

    this.mainFontChanged();

    this.colorChanged(this.textEdit.textColor());
    this.colorChanged(this.initialColor);

    // dialog is initialized (kind of text is known):
    this.updateSpellCheck();

    if (cbSimpleText.checked) {
        this.sourceEdit.setFocus(Qt.OtherFocusReason);
        this.sourceEdit.selectAll();
    }
    else {
        this.textEdit.setFocus(Qt.OtherFocusReason);
        this.textEdit.selectAll();
    }

    this.currentCharFormatChanged(this.textEdit.currentCharFormat());
    //this.colorChanged();

    // exec text dialog:
    // from here on, changing the main font, format or height switches the
    // text style to "Custom" if the values deviate from the text style:
    this.mainStyleUpdateEnabled = true;
    var res = this.dialog.exec();
    this.mainStyleUpdateEnabled = false;
    if (this.tabWidget.currentIndex===0) {
        this.updateSource(true);
    }

    if (RSettings.getQtVersion() >= 0x060000) {
        // disconnect clipboard from changed event handler:
        getClipboard().dataChanged.disconnect(this, this.clipboardDataChanged);
    }

    // analyze dialog input:
    var textDataOut;
    if (isNull(textDataIn)) {
        if (this.mode === TextDialog.Mode.Attribute) {
            textDataOut = new RAttributeData();
        }
        else if (this.mode === TextDialog.Mode.AttributeDefinition) {
            textDataOut = new RAttributeDefinitionData();
        }
        else {
            textDataOut = new RTextData();
        }
    }
    else {
        textDataOut = textDataIn;
    }

    // simple text or rich text: set first, backward and upside down of a
    // text style only apply to simple texts:
    var wasSimple = textDataOut.isSimple();
    if (this.mode === TextDialog.Mode.Attribute ||
        this.mode === TextDialog.Mode.AttributeDefinition) {
        textDataOut.setSimple(true);
    }
    else {
        textDataOut.setSimple(cbSimpleText.checked);
    }

    // text style: a newly assigned text style is applied first (values that
    // are not shown in the dialog, e.g. backward or upside down):
    var textStyleId = this.getStyleId(comboMainStyle);
    if (textStyleId!==RObject.INVALID_ID && !isNull(this.document)) {
        var textStyle = this.document.queryTextStyle(textStyleId);
        if (!isNull(textStyle)) {
            if (textStyleId!==textDataOut.getTextStyleId()) {
                textDataOut.applyTextStyle(textStyle);
            }
            else if (!wasSimple && textDataOut.isSimple()) {
                // text with a style was turned into a simple text:
                textDataOut.setBackward(textStyle.isBackward());
                textDataOut.setUpsideDown(textStyle.isUpsideDown());
            }
        }
    }
    textDataOut.setTextStyleId(textStyleId);

    textDataOut.setFontName(comboMainFont.currentFont.family());
    textDataOut.setBold(checkMainBold.checked);
    textDataOut.setItalic(checkMainItalic.checked);
    textDataOut.setTextHeight(editMainHeight.getValue());
    var xScale = editMainXScale.getValue();
    if (textStyleSupport && isNumber(xScale) && xScale>0.0) {
        textDataOut.setXScale(xScale);
    }

    if (buttonTopLeft.checked || buttonTopCenter.checked || buttonTopRight.checked) {
        textDataOut.setVAlign(RS.VAlignTop);
    }
    else if (buttonMiddleLeft.checked || buttonMiddleCenter.checked || buttonMiddleRight.checked) {
        textDataOut.setVAlign(RS.VAlignMiddle);
    }
    else if (buttonBaseLeft.checked || buttonBaseCenter.checked || buttonBaseRight.checked) {
        textDataOut.setVAlign(RS.VAlignBase);
    }
    else if (buttonBottomLeft.checked || buttonBottomCenter.checked || buttonBottomRight.checked) {
        textDataOut.setVAlign(RS.VAlignBottom);
    }

    if (buttonTopLeft.checked || buttonMiddleLeft.checked || buttonBaseLeft.checked || buttonBottomLeft.checked) {
        textDataOut.setHAlign(RS.HAlignLeft);
    }
    else if (buttonTopCenter.checked || buttonMiddleCenter.checked || buttonBaseCenter.checked || buttonBottomCenter.checked) {
        textDataOut.setHAlign(RS.HAlignCenter);
    }
    else if (buttonTopRight.checked || buttonMiddleRight.checked || buttonBaseRight.checked || buttonBottomRight.checked) {
        textDataOut.setHAlign(RS.HAlignRight);
    }

    //textDataOut.setDrawingDirection();
    //textDataOut.setLineSpacingStyle();

    textDataOut.setLineSpacingFactor(editLineSpacingFactor.getValue());
    textDataOut.setAngle(editAngle.getValue());

    // init values specific to attributes / attribute definitions:
    if (this.mode === TextDialog.Mode.Attribute ||
        this.mode === TextDialog.Mode.AttributeDefinition) {

        textDataOut.setSimple(true);
        textDataOut.setTag(this.dialog.findChild("AttributeTag").text);
        if (this.mode === TextDialog.Mode.AttributeDefinition) {
            textDataOut.setPrompt(this.dialog.findChild("AttributePrompt").text);
        }
        textDataOut.setText(this.dialog.findChild("AttributeValue").text);
    }
    else {
        textDataOut.setSimple(cbSimpleText.checked);
        textDataOut.setText(this.sourceEdit.toPlainText());
    }

    WidgetFactory.saveState(this.dialog);

    // save state of unsupported widgets:
    RSettings.setValue("TextDialog/VAlignment", textDataOut.getVAlign());
    RSettings.setValue("TextDialog/HAlignment", textDataOut.getHAlign());
    RSettings.setValue("TextDialog/MainFont", textDataOut.getFontName());
    if (res && isNull(textDataIn) && textStyleSupport) {
        // name of the text style used or empty for "Custom":
        var usedStyleName = "";
        if (textStyleId!==RObject.INVALID_ID && !isNull(this.document)) {
            usedStyleName = this.document.getTextStyleName(textStyleId);
        }
        RSettings.setValue("TextDialog/MainStyle", usedStyleName);
    }

    destrDialog(this.dialog);
    EAction.activateMainWindow();

    if (res) {
        return textDataOut;
    }
    else {
        return undefined;
    }
};

/**
 * Shows the standard context menu of the given text edit with the QCAD
 * icons of this dialog instead of the Qt / platform theme icons.
 */
TextDialog.prototype.initContextMenu = function(edit) {
    if (isNull(edit)) {
        return;
    }

    var self = this;
    edit.contextMenuPolicy = Qt.CustomContextMenu;
    edit.customContextMenuRequested.connect(function(pos) {
        var menu = edit.createStandardContextMenu();
        if (isNull(menu)) {
            return;
        }

        // object names as set by Qt for the standard actions:
        var icons = {
            "edit-undo" : self.actionUndo.icon,
            "edit-redo" : self.actionRedo.icon,
            "edit-cut" : self.actionCut.icon,
            "edit-copy" : self.actionCopy.icon,
            "edit-paste" : self.actionPaste.icon
        };

        var actions = menu.actions();
        var pasteIndex = -1;
        for (var i=0; i<actions.length; i++) {
            var icon = icons[actions[i].objectName];
            if (!isNull(icon)) {
                actions[i].icon = icon;
            }
            if (actions[i].objectName==="edit-paste") {
                pasteIndex = i;
            }
        }

        // rich text edit only: paste clipboard contents without formatting:
        // (action of the dialog with keyboard shortcut Ctrl+Shift+V)
        if (edit===self.textEdit && pasteIndex!==-1 && !isNull(self.actionPastePlain)) {
            // menu entry with the shortcut as part of the text (after a
            // tab, like the Qt standard entries): shortcuts of actions are
            // not shown in context menus on all platforms (e.g. macOS):
            var actionPastePlain = new QAction(
                self.actionPastePlain.icon,
                self.actionPastePlain.text + "\t" + self.actionPastePlain.shortcut.toString(QKeySequence.NativeText),
                menu
            );
            actionPastePlain.objectName = "edit-paste-plain-text-menu";
            actionPastePlain.enabled = self.actionPastePlain.enabled;
            actionPastePlain.triggered.connect(self, self.pasteAsPlainText);
            if (pasteIndex+1<actions.length) {
                menu.insertAction(actions[pasteIndex+1], actionPastePlain);
            }
            else {
                menu.addAction(actionPastePlain);
            }
        }

        // spelling suggestions for the word under the mouse cursor (if the
        // spell checker module is loaded):
        if (edit===self.textEdit || self.isTextSource(edit)) {
            self.addSpellCheckActions(menu, edit, pos);
        }

        menu.exec(QCursor.pos());
        if (!isDeleted(menu)) {
            destr(menu);
        }
    });
};

/**
 * \return True if the spell checker module (qcadspell, QCAD Professional)
 * is loaded. Without it, this dialog offers no spell checking.
 */
TextDialog.hasSpellChecker = function() {
    return typeof(RSpellHighlighter)!=="undefined" && typeof(RSpellChecker)!=="undefined";
};

/**
 * \return True if the given text edit is the source edit and shows the
 * text of a text entity as it is stored.
 */
TextDialog.prototype.isTextSource = function(edit) {
    return !isNull(edit) && edit===this.sourceEdit && this.mode===TextDialog.Mode.Text;
};

/**
 * \return True if the given text edit is the source edit and shows the
 * text of a simple text (plain text with at most a few special codes).
 */
TextDialog.prototype.isSimpleTextSource = function(edit) {
    if (!this.isTextSource(edit)) {
        return false;
    }
    var cbSimpleText = this.dialog.findChild("SimpleText");
    return !isNull(cbSimpleText) && cbSimpleText.checked;
};

/**
 * Check spelling as you type: misspelled words are underlined with a red
 * wavy line in the rich text edit and in the source edit. In the source
 * edit, only the text that is shown in the drawing is checked, not the
 * formatting codes. The underline is not part of the text.
 *
 * Switches spell checking on or off for both text edits, according to
 * the user's preference and to the kind of text. Uses the dictionaries
 * chosen in the spell checker tool (Edit > Spell Checker) or in the context
 * menu of the text edits.
 *
 * Does nothing if the spell checker module is not loaded.
 */
TextDialog.prototype.updateSpellCheck = function() {
    if (!TextDialog.hasSpellChecker() || isNull(this.textEdit)) {
        return;
    }

    var on = RSettings.getBoolValue("TextDialog/SpellCheck", true);
    if (on) {
        RSpellChecker.activatePreferredDictionaries();
    }

    if (on) {
        RSpellHighlighter.install(this.textEdit);
    }
    else {
        RSpellHighlighter.uninstall(this.textEdit);
    }

    if (!isNull(this.sourceEdit)) {
        if (on && this.isSimpleTextSource(this.sourceEdit)) {
            RSpellHighlighter.installForSimpleText(this.sourceEdit);
        }
        else if (on && this.isTextSource(this.sourceEdit)) {
            RSpellHighlighter.installForFormattedText(this.sourceEdit);
        }
        else {
            RSpellHighlighter.uninstall(this.sourceEdit);
        }
    }
};

/**
 * Adds spelling suggestions and spell checking actions for the word at
 * the given position to the given context menu of the given text edit.
 */
TextDialog.prototype.addSpellCheckActions = function(menu, edit, pos) {
    if (!TextDialog.hasSpellChecker()) {
        return;
    }

    var self = this;
    var enabled = RSpellHighlighter.isInstalled(edit);

    if (enabled) {
        // misspelled word at the given position:
        var range = RSpellHighlighter.getMisspelledRangeAt(edit, pos);
        var start = -1;
        var len = 0;
        if (range.length===2) {
            start = range[0];
            len = range[1];
        }

        if (start!==-1) {
            // the word as it is shown in the drawing (source: without codes):
            var word = RSpellHighlighter.getPlainText(edit, start, len);

            // suggestions, actions for the word, separator, standard actions:
            var actions = menu.actions();
            var first = actions.length>0 ? actions[0] : undefined;
            var add = function(action) {
                if (isNull(first)) {
                    menu.addAction(action);
                }
                else {
                    menu.insertAction(first, action);
                }
                return action;
            };

            var suggestions = RSpellChecker.suggest(word);
            if (suggestions.length===0) {
                var actionNone = add(new QAction(qsTr("No Spelling Suggestions"), menu));
                actionNone.objectName = "spell-no-suggestions";
                actionNone.setEnabled(false);
            }
            var addSuggestion = function(suggestion) {
                var a = add(new QAction(suggestion, menu));
                a.objectName = "spell-suggestion";
                var font = a.font;
                font.setBold(true);
                a.font = font;
                a.setEnabled(!edit.readOnly);
                a.triggered.connect(function() {
                    self.replaceMisspelledWord(edit, start, len, suggestion);
                });
            };
            for (var k=0; k<suggestions.length && k<8; k++) {
                addSuggestion(suggestions[k]);
            }

            add(new QAction(menu)).setSeparator(true);

            var actionAdd = add(new QAction(qsTr("Add to Personal Word List"), menu));
            actionAdd.objectName = "spell-add";
            actionAdd.triggered.connect(function() {
                RSpellChecker.addWord(word);
                RSpellHighlighter.rehighlightAll();
            });

            var actionIgnore = add(new QAction(qsTr("Ignore All"), menu));
            actionIgnore.objectName = "spell-ignore-all";
            actionIgnore.triggered.connect(function() {
                RSpellChecker.ignoreWord(word);
                RSpellHighlighter.rehighlightAll();
            });

            add(new QAction(menu)).setSeparator(true);
        }
    }

    menu.addSeparator();

    this.addSpellLanguageMenu(menu, edit);

    var actionToggle = new QAction(qsTr("Check Spelling While Typing"), menu);
    actionToggle.objectName = "spell-toggle";
    actionToggle.checkable = true;
    actionToggle.checked = enabled;
    actionToggle.triggered.connect(function() {
        RSettings.setValue("TextDialog/SpellCheck", !RSpellHighlighter.isInstalled(edit));
        self.updateSpellCheck();
    });
    menu.addAction(actionToggle);
};

/**
 * Adds the sub menu "Spelling Language" to the given context menu of the
 * given text edit: the languages (dictionaries) used to check the
 * spelling are checked. Languages that are not installed yet are marked
 * and are downloaded when they are chosen.
 */
TextDialog.prototype.addSpellLanguageMenu = function(menu, edit) {
    var self = this;
    var active = RSpellChecker.getActiveDictionaries();
    var available = RSpellChecker.getAvailableDictionaries();

    // active languages first, then installed ones, then the others:
    var groups = [[], [], []];
    for (var i=0; i<available.length; i++) {
        var code = available[i];
        if (active.indexOf(code)!==-1) {
            groups[0].push(code);
        }
        else if (RSpellChecker.isInstalled(code)) {
            groups[1].push(code);
        }
        else if (RSpellChecker.isDownloadable(code)) {
            groups[2].push(code);
        }
    }

    var subMenu = new QMenu(qsTr("Spelling Language"), menu);
    subMenu.objectName = "spell-language-menu";

    var addLanguage = function(code, installed) {
        var text = RSpellChecker.getDictionaryName(code);
        if (!installed) {
            // indicator for languages that are downloaded when chosen:
            var mb = Math.max(RSpellChecker.getDictionarySize(code) / 1000000.0, 0.1);
            text += "  \u2193 " + qsTr("Download (%1 MB)").arg(mb.toFixed(1));
        }
        // "&" in a name is not a keyboard shortcut:
        var a = new QAction(text.replace(/&/g, "&&"), subMenu);
        a.objectName = "spell-language-" + code;
        a.checkable = true;
        a.checked = active.indexOf(code)!==-1;
        if (!installed) {
            a.toolTip = qsTr("This language is downloaded when it is chosen");
        }
        a.triggered.connect(function() {
            self.toggleSpellLanguage(edit, code);
        });
        subMenu.addAction(a);
    };

    for (var g=0; g<groups.length; g++) {
        if (g>0 && groups[g].length>0 && !subMenu.isEmpty()) {
            subMenu.addSeparator();
        }
        for (var k=0; k<groups[g].length; k++) {
            addLanguage(groups[g][k], g<2);
        }
    }

    if (subMenu.isEmpty()) {
        var actionNone = new QAction(qsTr("No Languages Available"), subMenu);
        actionNone.setEnabled(false);
        subMenu.addAction(actionNone);
    }

    var action = menu.addMenu(subMenu);
    if (!isNull(action)) {
        action.objectName = "spell-language";
    }
};

/**
 * Switches the given language (dictionary code) on or off for spell
 * checking. The language is downloaded first if it is not installed.
 * Switching a language on also switches on check spelling while typing
 * for the given text edit. The choice is shared with the spell checker
 * tool (Edit > Spell Checker).
 */
TextDialog.prototype.toggleSpellLanguage = function(edit, code) {
    var codes = RSpellChecker.getActiveDictionaries();
    var idx = codes.indexOf(code);
    var switchOn = idx===-1;

    if (!switchOn) {
        codes.splice(idx, 1);
    }
    else {
        if (!RSpellChecker.isInstalled(code)) {
            QGuiApplication.setOverrideCursor(new QCursor(Qt.WaitCursor));
            var ok = RSpellChecker.download(code);
            QGuiApplication.restoreOverrideCursor();
            if (!ok) {
                TextDialog.showSpellLanguageError(
                    this.dialog,
                    qsTr("The language '%1' could not be downloaded.").arg(RSpellChecker.getDictionaryName(code))
                    + "\n" + RSpellChecker.getLastError());
                return;
            }
        }
        codes.push(code);
    }

    QGuiApplication.setOverrideCursor(new QCursor(Qt.WaitCursor));
    var loaded = RSpellChecker.setActiveDictionaries(codes);
    QGuiApplication.restoreOverrideCursor();
    if (!loaded) {
        TextDialog.showSpellLanguageError(this.dialog, RSpellChecker.getLastError());
    }
    RSpellChecker.setPreferredDictionaries(RSpellChecker.getActiveDictionaries());

    if (switchOn && !RSpellHighlighter.isInstalled(edit)) {
        RSettings.setValue("TextDialog/SpellCheck", true);
        this.updateSpellCheck();
    }
    RSpellHighlighter.rehighlightAll();
};

/**
 * Shows the given error message about a spelling language.
 */
TextDialog.showSpellLanguageError = function(parent, text) {
    QMessageBox.warning(parent, qsTr("Spelling Language"), text);
};

/**
 * Replaces the given range of the given text edit with the given word
 * (one undo step). The word keeps the format of the first character of
 * the replaced range.
 */
TextDialog.prototype.replaceMisspelledWord = function(edit, start, len, replacement) {
    var cursor = edit.textCursor();

    if (edit===this.sourceEdit) {
        // source: codes inside of the replaced word are kept after it,
        // characters with a meaning in formatted text are escaped
        var text = replacement;
        if (!this.isSimpleTextSource(edit)) {
            text = text.replace(/\\/g, "\\\\").replace(/\{/g, "\\{").replace(/\}/g, "\\}");
        }
        text += RSpellHighlighter.getInnerCodes(edit, start, len);
        cursor.beginEditBlock();
        cursor.setPosition(start);
        cursor.setPosition(start+len, QTextCursor.KeepAnchor);
        cursor.insertText(text);
        cursor.endEditBlock();
        edit.setTextCursor(cursor);
        return;
    }

    // format of the first character of the word (the format of a cursor
    // without selection is that of the character before it):
    cursor.setPosition(start+1);
    var format = cursor.charFormat();
    cursor.beginEditBlock();
    cursor.setPosition(start);
    cursor.setPosition(start+len, QTextCursor.KeepAnchor);
    cursor.insertText(replacement);
    // apply the format to the inserted word:
    cursor.setPosition(start);
    cursor.setPosition(start+replacement.length, QTextCursor.KeepAnchor);
    cursor.setCharFormat(format);
    cursor.endEditBlock();
    cursor.setPosition(start+replacement.length);
    edit.setTextCursor(cursor);
};

TextDialog.prototype.setupEditActions = function() {
    var a;

    a = this.actionUndo = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Undo.svg")), qsTr("&Undo"), this.dialog);
    a.shortcut = QKeySequence.Undo;
    this.dialog.findChild("Undo").setDefaultAction(a);

    a = this.actionRedo = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Redo.svg")), qsTr("&Redo"), this.dialog);
    a.shortcut = QKeySequence.Redo;
    this.dialog.findChild("Redo").setDefaultAction(a);

    a = this.actionCut = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Cut.svg")), qsTr("Cu&t"), this.dialog);
    a.shortcut = QKeySequence.Cut;
    this.dialog.findChild("Cut").setDefaultAction(a);

    a = this.actionCopy = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Copy.svg")), qsTr("&Copy"), this.dialog);
    a.shortcut = QKeySequence.Copy;
    this.dialog.findChild("Copy").setDefaultAction(a);

    a = this.actionPaste = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Paste.svg")), qsTr("&Paste"), this.dialog);
    a.shortcut = QKeySequence.Paste;
    this.dialog.findChild("Paste").setDefaultAction(a);

    this.actionPaste.setEnabled(!getClipboard().text().isEmpty());

    // paste clipboard contents without formatting:
    a = this.actionPastePlain = new QAction(this.actionPaste.icon, qsTr("Paste as Plain Text"), this.dialog);
    a.objectName = "edit-paste-plain-text";
    a.shortcut = new QKeySequence("Ctrl+Shift+V");
    a.triggered.connect(this, this.pasteAsPlainText);
    this.dialog.addAction(a);
};

/**
 * Pastes the text of the clipboard without its formatting into the text
 * edit that is shown.
 */
TextDialog.prototype.pasteAsPlainText = function() {
    var edit = this.textEdit;
    if (!isNull(this.tabWidget) && this.tabWidget.currentIndex===1) {
        edit = this.sourceEdit;
    }
    if (isNull(edit) || edit.readOnly || !edit.enabled) {
        return;
    }
    var text = getClipboard().text();
    if (!text.isEmpty()) {
        edit.insertPlainText(text);
    }
};

TextDialog.prototype.setupTextActions = function() {
    this.actionTextBold = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Bold.svg")), qsTr("&Bold"), this.dialog);
    this.actionTextBold.shortcut = new QKeySequence("Ctrl+B");
    var bold = new QFont();
    bold.setBold(true);
    this.actionTextBold.font = bold;
    this.actionTextBold.triggered.connect(this, this.textBold);
    this.actionTextBold.checkable = true;
    this.dialog.findChild("Bold").setDefaultAction(this.actionTextBold);

    this.actionTextItalic = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Italic.svg")), qsTr("&Italic"), this.dialog);
    this.actionTextItalic.shortcut = new QKeySequence("Ctrl+I");
    var italic = new QFont();
    italic.setItalic(true);
    this.actionTextItalic.font = italic;
    this.actionTextItalic.triggered.connect(this, this.textItalic);
    this.actionTextItalic.checkable = true;
    this.dialog.findChild("Italic").setDefaultAction(this.actionTextItalic);

    this.actionTextUnderline = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Underline.svg")), qsTr("&Underline"), this.dialog);
    this.actionTextUnderline.shortcut = new QKeySequence("Ctrl+U");
    var underline = new QFont();
    underline.setUnderline(true);
    this.actionTextUnderline.font = underline;
    this.actionTextUnderline.triggered.connect(this, this.textUnderline);
    this.actionTextUnderline.checkable = true;
    this.dialog.findChild("Underline").setDefaultAction(this.actionTextUnderline);

    this.actionTextStrikethrough = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Strikethrough.svg")), qsTr("&Strikethrough"), this.dialog);
    this.actionTextStrikethrough.shortcut = new QKeySequence("Shift+Ctrl+X");
    var strikethrough = new QFont();
    strikethrough.setStrikeOut(true);
    this.actionTextStrikethrough.font = strikethrough;
    this.actionTextStrikethrough.triggered.connect(this, this.textStrikethrough);
    this.actionTextStrikethrough.checkable = true;
    this.dialog.findChild("Strikethrough").setDefaultAction(this.actionTextStrikethrough);

    this.actionTextOverline = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Overline.svg")), qsTr("&Overline"), this.dialog);
    var overline = new QFont();
    overline.setOverline(true);
    this.actionTextOverline.font = overline;
    this.actionTextOverline.triggered.connect(this, this.textOverline);
    this.actionTextOverline.checkable = true;
    this.dialog.findChild("Overline").setDefaultAction(this.actionTextOverline);

    this.actionSubscript = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Subscript.svg")), qsTr("&Subscript"), this.dialog);
    this.actionSubscript.shortcut = new QKeySequence("Shift+Ctrl+B");
    this.actionSubscript.triggered.connect(this, this.textSubscript);
    this.actionSubscript.checkable = true;
    this.dialog.findChild("Subscript").setDefaultAction(this.actionSubscript);

    this.actionSuperscript = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Superscript.svg")), qsTr("&Superscript"), this.dialog);
    this.actionSuperscript.shortcut = new QKeySequence("Shift+Ctrl+P");
    this.actionSuperscript.triggered.connect(this, this.textSuperscript);
    this.actionSuperscript.checkable = true;
    this.dialog.findChild("Superscript").setDefaultAction(this.actionSuperscript);

//    this.actionZoomIn = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/ZoomIn.svg")), qsTr("Zoom &In"), this.dialog);
//    this.actionZoomIn.shortcut = new QKeySequence(Qt.ControlModifier | Qt.Key_Plus);
//    this.actionZoomIn.triggered.connect(this.textEdit, this.textEdit.zoomIn);
//    this.dialog.findChild("ZoomIn").setDefaultAction(this.actionZoomIn);

//    this.actionZoomOut = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/ZoomOut.svg")), qsTr("Zoom &Out"), this.dialog);
//    this.actionZoomOut.shortcut = new QKeySequence(Qt.ControlModifier | Qt.Key_Minus);
//    this.actionZoomOut.triggered.connect(this.textEdit, this.textEdit.zoomOut);
//    this.dialog.findChild("ZoomOut").setDefaultAction(this.actionZoomOut);

    var pix = new QPixmap(16, 16);
    pix.fill(new QColor(Qt.black));
    this.actionTextColor = new QAction(new QIcon(pix), qsTr("&Color..."), this.dialog);
    this.actionTextColor.triggered.connect(this, this.textColor);
    this.dialog.findChild("Color").setDefaultAction(this.actionTextColor);

    this.actionTextSymbol = new QAction(new QIcon(autoIconPath(TextDialog.basePath + "/Symbol.svg")), qsTr("&Special Characters..."), this.dialog);
    this.actionTextSymbol.triggered.connect(this, this.textSymbol);
    this.dialog.findChild("Symbol").setDefaultAction(this.actionTextSymbol);
    
    this.comboFont = this.dialog.findChild("Font");
    if (RSettings.getQtVersion() >= 0x060000) {
        this.comboFont.textActivated.connect(this, this.textFamily);
    }
    else {
        this.comboFont["activated(QString)"].connect(this, this.textFamily);
    }


    this.comboSize = this.dialog.findChild("Height");
    this.comboSize.editable = true;
    if (RSettings.getQtVersion() >= 0x060000) {
        this.comboSize.textActivated.connect(this, this.textSize);
    }
    else {
        this.comboSize["activated(QString)"].connect(this, this.textSize);
    }

    this.comboSize.setEditText("1.0");
    this.comboSize.editTextChanged.connect(this, this.textSize);
};

/**
 * \return Main font to use with main height set in in drawing units
 * as points. E.g. a font with point size 15.0 means the font height
 * is really 15 drawing units.
 */
TextDialog.prototype.getMainFont = function() {
    // get main font with main height:
    var comboMainFont = this.dialog.findChild("MainFont");
    var font = comboMainFont.currentFont;

    var editMainHeight = this.dialog.findChild("MainHeight");
    var h = editMainHeight.getValue();
    if (isNumber(h) && h>0.0) {
        font.setPointSizeF(h);
    }

    var checkMainBold = this.dialog.findChild("MainBold");
    font.setBold(checkMainBold.checked);

    var checkMainItalic = this.dialog.findChild("MainItalic");
    font.setItalic(checkMainItalic.checked);

    return font;
};


/**
 * Called when user changes the main font (initial font for text).
 */
TextDialog.prototype.mainFontChanged = function() {
    this.updateMainStyle();

    var font = this.getMainFont();
    if (font.pointSizeF()>RS.PointTolerance) {
        this.fontHeightFactor = RSettings.getDoubleValue("Text/PreviewFontSize", 14.0) / font.pointSizeF();
    }
    else {
        this.fontHeightFactor = 10.0;
    }

    if (this.tabWidget.currentIndex===1) {
        this.updateRichText(true);
    }

    var document = this.getTextDocument();
    var html = document.toHtml();

//    qDebug("\n\nmainFontChanged: html before fix: ", html, "\n\n");

    html = this.fixHtml(html);

//    qDebug("\n\nmainFontChanged: html after fix: ", html, "\n\n");

    var previousMainFont = this.mainFont;
    this.mainFont = font;

    font.setPointSizeF(font.pointSizeF() * this.fontHeightFactor);
    this.textEdit.font = font;
    document.defaultFont = font;

    //qDebug("\n\nHTML after setting default font: \n", html, "\n\n");

    // replace all fonts that matched the previous main font with new
    // main font. this is _most likely_ what the user expects:
    if (!isNull(previousMainFont)) {
        html.replace("font-family:'%1';".arg(previousMainFont.family()),
                     "font-family:'%1';".arg(font.family()));
    }

//    qDebug("\n\nmainFontChanged: html after font replace: ", html, "\n\n");

    this.textEdit.setHtml(html);

//    qDebug("\n\nnew html: ", this.getTextDocument().toHtml(), "\n\n");

    this.updateSource(true);

};

TextDialog.prototype.fixHtml = function(html) {
    var font = this.getMainFont();

    //html = html.replace(/>[ ]*</, "><");
    var startIndex = html.indexOf("<body");
    var htmlNbsp = html.substr(0, startIndex);
    var cdata = false;
    for (var i=startIndex; i<html.length; i++) {
        if (html[i]==='<') {
            cdata = false;
        }
        else if (html[i]==='>') {
            cdata = true;
        }
        // create nbsp from all spaces. QTextEdit will simplify white space
        // to one single space otherwise.
        else if (cdata && (html[i]===' ' || html[i]==='\u00A0')) {
            htmlNbsp += '&nbsp;';
            continue;
        }

        htmlNbsp += html[i];
    }

    // change font in HTML directly. changing default font of document
    // keeps content formatting by adding font style with previous
    // default font to all content:
    var dom = new QDomDocument();
    if (RSettings.getQtVersion()>=0x060500) {
        dom.setContent(htmlNbsp);
    }
    else {
        dom.setContent(htmlNbsp, false);
    }

    var docElem = dom.documentElement();

    //qDebug("initial font color: ", this.initialColor);

    var n = docElem.firstChild();
    while (!n.isNull()) {
        var e = n.toElement();
        if(!e.isNull()) {
            if (e.tagName().toLowerCase()==="body") {
                var qcol = this.initialColor.toCompat();
                var bodyStyle = ("font-family:'%1';" +
                        "font-size:%2pt;" +
                        "font-weight:%3;" +
                        "font-style:%4;" +
                        "color:%5;")
                        .arg(font.family())
                        .arg(font.pointSizeF() * this.fontHeightFactor)
                        .arg(font.weight()<=QFont.Normal ? "normal" : "bold")
                        .arg(font.italic() ? "italic" : "normal")
                        .arg(qcol.name());

                // brighter background of text area in macOS/Window/Linux dark mode:
                if (RSettings.hasDarkGuiBackground()) {
                    bodyStyle += "background-color:#dddddd;";
                }

                e.setAttribute("style", bodyStyle);
            }
        }
        n = n.nextSibling();
    }

    return dom.toString(-1);
};

TextDialog.prototype.simpleTextToggled = function(enable) {
    // source of simple text is spell checked:
    this.updateSpellCheck();

    if (this.mode!==TextDialog.Mode.Text) {
        return;
    }

    var editLineSpacingFactor = this.dialog.findChild("LineSpacingFactor");

    if (enable) {
        this.tabWidget.setTabEnabled(0, false);
        this.tabWidget.currentIndex = 1;
        editLineSpacingFactor.enabled = false;
    }
    else {
        this.tabWidget.setTabEnabled(0, true);
        this.tabWidget.currentIndex = 0;
        editLineSpacingFactor.enabled = true;
    }
};

TextDialog.prototype.mergeFormatOnWordOrSelection = function(format) {
    var cursor = this.textEdit.textCursor();
    if (!cursor.hasSelection()) {
        cursor.select(QTextCursor.WordUnderCursor);
    }
    cursor.mergeCharFormat(format);
    this.textEdit.mergeCurrentCharFormat(format);
};

/**
 * Called when user clicks bold button.
 */
TextDialog.prototype.textBold = function() {
    var fmt = new QTextCharFormat();
    fmt.setFontWeight(this.actionTextBold.checked ? QFont.Bold : QFont.Normal);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user clicks italic button.
 */
TextDialog.prototype.textItalic = function() {
    var fmt = new QTextCharFormat();
    fmt.setFontItalic(this.actionTextItalic.checked);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user clicks underline button.
 */
TextDialog.prototype.textUnderline = function() {
    var fmt = new QTextCharFormat();
    fmt.setFontUnderline(this.actionTextUnderline.checked);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user clicks strikethrough button.
 */
TextDialog.prototype.textStrikethrough = function() {
    var fmt = new QTextCharFormat();
    fmt.setFontStrikeOut(this.actionTextStrikethrough.checked);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user clicks overline button.
 */
TextDialog.prototype.textOverline = function() {
    var fmt = new QTextCharFormat();
    fmt.setFontOverline(this.actionTextOverline.checked);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user clicks subscript button.
 */
TextDialog.prototype.textSubscript = function() {
    var fmt = new QTextCharFormat();
    fmt.setVerticalAlignment(this.actionSubscript.checked ? QTextCharFormat.AlignSubScript : QTextCharFormat.AlignNormal);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user clicks superscript button.
 */
TextDialog.prototype.textSuperscript = function() {
    var fmt = new QTextCharFormat();
    fmt.setVerticalAlignment(this.actionSuperscript.checked ? QTextCharFormat.AlignSuperScript : QTextCharFormat.AlignNormal);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user changes font.
 */
TextDialog.prototype.textFamily = function(f) {
    var fmt = new QTextCharFormat();
    // Qt 5.13, 5.14, 5.15 bug: appends the font as fall-back instead of setting the font:
    //fmt.setFontFamily(f);
    fmt.setFontFamilies([f]);
    this.mergeFormatOnWordOrSelection(fmt);
};

/**
 * Called when user changes font size.
 */
TextDialog.prototype.textSize = function(p) {
    var pointSize = parseFloat(p);
    if (pointSize > 0) {
        var fmt = new QTextCharFormat();
        fmt.setFontPointSize(pointSize * this.fontHeightFactor);
        this.mergeFormatOnWordOrSelection(fmt);
    }
};

/**
 * Called when user changes font color.
 */
TextDialog.prototype.textColor = function() {
    var colorNameList = RColor.getNameList(false);
    var colorList = RColor.getColorList(false);
    if (colorNameList.length!==colorList.length) {
        qWarning("Not same number of colors as color names. Aborting...");
        return;
    }

    var menu = new QMenu(this.dialog);
    for (var i=0; i < colorNameList.length; ++i) {
        var label = colorNameList[i];
        var color = colorList[i];

        if (label==="---") {
            menu.addSeparator();
        }
        else {
            var action = menu.addAction(RColor.getIcon(color, new QSize(16,16)), label);
            action.setProperty("color", color);
            action.iconVisibleInMenu = true;
        }
    }

    var chosenAction = menu.exec(QCursor.pos());
    if (isNull(chosenAction)) {
        return;
    }

    var chosenColor = chosenAction.property("color");
    if (chosenColor.isValid()) {
        if (chosenColor.isByLayer()) {
            chosenColor = RColor.CompatByLayer;
        }
        else if (chosenColor.isByBlock()) {
            chosenColor = RColor.CompatByBlock;
        }
        else {
            chosenColor = new QColor(chosenColor.red(), chosenColor.green(), chosenColor.blue(), chosenColor.alpha());
        }
    }
    else {
        // custom color: show color dialog:
        chosenColor = QColorDialog.getColor(this.textEdit.textColor(), this.dialog);
        if (!chosenColor.isValid()) {
            // color dialog canceled:
            return;
        }
    }

    var fmt = new QTextCharFormat();
    fmt.setForeground(new QBrush(chosenColor));
    this.mergeFormatOnWordOrSelection(fmt);
    this.colorChanged(chosenColor);
};

/**
 * Called when user is about to insert a symbol (special character).
 */
TextDialog.prototype.textSymbol = function() {
    var action;
    
    var menu = new QMenu(this.dialog);
    
    // common special characters
    var textWidget = this.dialog.findChild("Text");
    var charsMap = this.getSpecialCharsMap();
    var keys = charsMap.getKeys();
    for (var i = 0; i < keys.length; ++i) {
        var str = charsMap.get(keys[i])[0];
        var character = charsMap.get(keys[i])[1];
        action = menu.addAction(str + "\t" + character);
        var menuData = new SymbolMenuData(textWidget, character);
        action.triggered.connect(menuData, menuData.triggered);
    }

    // other characters
    menu.addSeparator();
    action = menu.addAction(qsTr("Others..."));
    action.triggered.connect(this, function(){
        var dlg = new CharacterMapDialog(this);
        dlg.show();
    });
    
    menu.exec(QCursor.pos());
};

/**
 * Character format under cursor changed. Update relevant controls.
 */
TextDialog.prototype.currentCharFormatChanged = function(format) {
    this.fontChanged(format.font());
    this.colorChanged(format.foreground().color());

    this.actionSubscript.setChecked(format.verticalAlignment()==QTextCharFormat.AlignSubScript);
    this.actionSuperscript.setChecked(format.verticalAlignment()==QTextCharFormat.AlignSuperScript);
};

/**
 * Called when user changes the current font or the font under the cursor changed.
 */
TextDialog.prototype.fontChanged = function(font) {
    activateFont(this.comboFont, font.family());

    this.comboSize.blockSignals(true);
    this.comboSize.setEditText("%1".arg(font.pointSizeF() / this.fontHeightFactor));
    this.comboSize.blockSignals(false);

    this.actionTextBold.setChecked(font.bold());
    this.actionTextItalic.setChecked(font.italic());
    this.actionTextUnderline.setChecked(font.underline());
    this.actionTextStrikethrough.setChecked(font.strikeOut());
    this.actionTextOverline.setChecked(font.overline());
};

/**
 * Called when user changes the current color or the color under the cursor changed.
 */
TextDialog.prototype.colorChanged = function(c) {
    if (isNull(c)) {
        return;
    }

    if (!RSettings.hasDarkGuiBackground()) {
        // make sure that very bright text is readable:
        if (c.lightness()>240) {
            var p = this.textEdit.palette;
            p.setColor(QPalette.Active, QPalette.Base, new QColor(Qt.lightGray));
            this.textEdit.palette = p;
        }
    }

    var pix = new QPixmap(16, 16);
    pix.fill(c);
    this.actionTextColor.icon = new QIcon(pix);
};

TextDialog.prototype.cursorPositionChanged = function() {
    //alignmentChanged(textEdit->alignment());

    // superscript / subscript never wraps around lines:
    // a new, empty line (Enter, Shift+Enter) always starts with normal
    // vertical alignment:
    var cursor = this.textEdit.textCursor();
    if (cursor.hasSelection()) {
        return;
    }

    var va = this.textEdit.currentCharFormat().verticalAlignment();
    if (va!=QTextCharFormat.AlignSuperScript && va!=QTextCharFormat.AlignSubScript) {
        return;
    }

    // check if the cursor is on an empty line
    // (paragraph and line separators are both line feeds in the plain text):
    var text = this.textEdit.toPlainText();
    var pos = cursor.position();
    var atLineStart = (pos<=0 || text.charAt(pos-1)=="\n");
    var atLineEnd = (pos>=text.length || text.charAt(pos)=="\n");
    if (!atLineStart || !atLineEnd) {
        return;
    }

    var fmt = new QTextCharFormat();
    fmt.setVerticalAlignment(QTextCharFormat.AlignNormal);
    // make sure an empty paragraph does not remember the alignment:
    cursor.mergeBlockCharFormat(fmt);
    this.textEdit.mergeCurrentCharFormat(fmt);
};

/**
 * Called to switch to default line spacing (factor 1.0).
 */
/*
TextDialog.prototype.useDefaultLineSpacing = function(checked) {
    var editLineSpacingFactor = this.dialog.findChild("LineSpacingFactor");
    if (checked) {
        editLineSpacingFactor.text = "1.0";
    }
    editLineSpacingFactor.enabled = !checked;
};
*/

/**
 * Called when clipboard text becomes available / unavailable.
 */
TextDialog.prototype.clipboardDataChanged = function() {
    if (isDeleted(this.actionPaste)) {
        return;
    }

    this.actionPaste.setEnabled(!getClipboard().text().isEmpty());
};

TextDialog.prototype.tabChanged = function(index) {
    switch (index) {
    case 0:
        this.updateRichText(false);
        break;

    case 1:
        this.updateSource(false);
        break;
    }
};

/**
 * Updates the source based on the rich text edit.
 */
TextDialog.prototype.updateSource = function(force) {
    if (this.getTextDocument().modified || force===true) {
        var html = this.textEdit.html;
        html = this.fixHtml(html);

        var textDocument = new QTextDocument();
        textDocument.setHtml(html);
        textDocument.defaultFont = this.getTextDocument().defaultFont;
        var cbSimpleText = this.dialog.findChild("SimpleText");
        var source = RTextBasedData.toEscapedText(textDocument, this.initialColor, this.fontHeightFactor, cbSimpleText.checked);
        //qDebug("source: \n\n", source, "\n\n");
        this.sourceEdit.setPlainText(source);
        this.getTextDocument().modified = false;
    }
};

/**
 * Updates the rich text edit based on the source.
 */
TextDialog.prototype.updateRichText = function(force) {
    if (this.getSourceDocument().modified || force===true) {
        var source = this.getSourceDocument().toPlainText();
        source = source.replace("\n", "\\P");
        var richText = RTextBasedData.toRichText(source, this.getMainFont(), this.fontHeightFactor);
        //qDebug("richText: \n\n", richText, "\n\n");

        this.textEdit.setHtml(richText);
        //qDebug("HTML from text edit: \n\n", this.textEdit.html, "\n\n");
        this.getSourceDocument().modified = false;
    }
};

//TextDialog.prototype.activateFont = function(fontComboBox, fontName) {
//    var index = fontComboBox.findText(fontName, Qt.MatchFixedString);
//    fontComboBox.setCurrentIndex(index);
//};

TextDialog.prototype.getSpecialCharsMap = function() {
    if (isNull(TextDialog.specialChars)) {
        TextDialog.specialChars = new MapCompat();
        TextDialog.specialChars.put("degree", [ qsTr("Degree"), "\u00B0" ]);
        TextDialog.specialChars.put("plus_minus", [ qsTr("Plus-Minus"), "\u00B1" ]);
        //TextDialog.specialChars.put("diameter", [ qsTr("Diameter"), "\u2300" ]);
        TextDialog.specialChars.put("diameter", [ qsTr("Diameter"), "\u00F8" ]);
        TextDialog.specialChars.put("allmost_equal", [ qsTr("Almost equal"), "\u2248" ]);
        TextDialog.specialChars.put("multiplication", [ qsTr("Multiplication"), "\u00D7" ]);
        TextDialog.specialChars.put("division", [ qsTr("Division"), "\u00F7" ]);
        TextDialog.specialChars.put("delta", [ qsTr("Delta"), "\u0394" ]);
        TextDialog.specialChars.put("pi", [ qsTr("Pi"), "\u03C0" ]);
        TextDialog.specialChars.put("identity", [ qsTr("Identity"), "\u2261" ]);
        TextDialog.specialChars.put("not_equal", [ qsTr("Not equal"), "\u2260" ]);
        TextDialog.specialChars.put("ohm", [ qsTr("Ohm"), "\u2126" ]);
        TextDialog.specialChars.put("omega", [ qsTr("Omega"), "\u03A9" ]);
        TextDialog.specialChars.put("squared", [ qsTr("Squared"), "\u00B2" ]);
        TextDialog.specialChars.put("cubed", [ qsTr("Cubed"), "\u00B3" ]);
        TextDialog.specialChars.put("nbsp", [ qsTr("No-break space"), "&nbsp;" ]);
    }
    return TextDialog.specialChars;
};
