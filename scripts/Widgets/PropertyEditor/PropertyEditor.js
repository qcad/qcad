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

include("scripts/EAction.js");
include("scripts/sprintf.js");
include("scripts/WidgetFactory.js");

/**
 * Internal helper class. Notified when properties are changed.
 */
function PropertyWatcher(propertyEditor, sender, propertyType) {
    this.propertyEditor = propertyEditor;
    this.sender = sender;
    this.propertyType = propertyType;
}

/**
 * Called when a property has been changed by the user. Triggers
 * a transaction to change the property of all selected entities
 * that match the current entity type filter.
 */
PropertyWatcher.prototype.propertyChanged = function(value) {
    // TODO:
    // only do something if the value has actually changed
    // remember edited status of widgets

    var attributes = this.propertyEditor.getPropertyAttributes(this.propertyType);

    var typeHint = RS.UnknownType;

    // read-only properties are never changed through the property editor
    // (controls of read-only properties stay enabled to allow copying the
    // value, so they can still emit editingFinished, e.g. when Enter is
    // pressed in a read-only field such as a spline knot value):
    if (attributes.isReadOnly()) {
        return;
    }

    // value is a list property (e.g. x coordinate of a vertex of a polyline):
    if (attributes.isList()) {
        if (isOfType(this.sender, RMathLineEdit)) {
            // text not edited: don't replace the exact value with the
            // rounded value that is displayed:
            if (this.sender.text===this.sender.property("originalText")) {
                return;
            }
            if (!isNull(this.sender.text)) {
                this.sender.setProperty("originalText", this.sender.text);
            }
        }
        var indexControlObjectName =
            PropertyEditorImpl.getIndexControlObjectName(this.propertyType.getPropertyGroupTitle());
        var indexControl = this.propertyEditor.widget.findChild(indexControlObjectName);
        var index = indexControl.value;
        value = this.sender.getValue();
        if (!isNumber(value)) {
            return;
        }
        this.propertyEditor.listPropertyChanged(this.propertyType, index, value);
        return;
    }

    // value is QFont:
    else if (isOfType(this.sender, QFontComboBox)) {
        var fontFamily = value.family();
        if (fontFamily.length===0) {
            // font varies:
            return;
        }
        value = fontFamily;
    }

    // value comes from a combo box:
    else if (isComboBox(this.sender)) {
        // value is index of combo box:
        if (isNumber(value)) {
            var data = this.sender.itemData(value);
            if (isNull(data)) {
                // no data, use index as value:
                this.propertyEditor.propertyChanged(this.propertyType, value);
                return;
            }
            if (data===PropertyEditor.varies) {
                // value is *VARIES*, don't change anything:
                return;
            }
            this.propertyEditor.propertyChanged(this.propertyType, data);
            return;
        }

        if (value===PropertyEditor.varies) {
            return;
        }
    }

    // value is string from a line edit (e.g. text contents):
    else if (isOfType(this.sender, QLineEdit)) {
        value = this.sender.text;
        if (value===PropertyEditor.varies) {
            return;
        }
    }

    // value is number from a math line edit:
    else if (isOfType(this.sender, RMathLineEdit)) {
        if (this.sender.text===this.sender.property("originalText")) {
            return;
        }
        if (!isNull(this.sender.text)) {
            this.sender.setProperty("originalText", this.sender.text);
        }
        value = this.sender.getValue();
        if (isNaN(value)) {
            this.propertyEditor.updateGui(true);
            return;
        }
        if (this.sender.isInteger()) {
            typeHint = RS.Int;
        }
    }

    // value is number from a math combo box:
    else if (isOfType(this.sender, RMathComboBox)) {
        if (this.sender.currentText===this.sender.property("originalText")) {
            return;
        }
        // note: a combo box has no 'text' property, use currentText:
        this.sender.setProperty("originalText", this.sender.currentText);
        value = this.sender.getValue();
        if (isNaN(value)) {
            this.propertyEditor.updateGui(true);
            return;
        }
    }

    this.propertyEditor.propertyChanged(this.propertyType, value, typeHint);
};

/**
 * Called when a custom property has been deleted by the user. Triggers
 * a transaction to delete the property from all selected entities
 * that match the current entity type filter.
 */
PropertyWatcher.prototype.propertyRemoved = function() {
    if (RSettings.getQtVersion() >= 0x060000) {
        this.propertyEditor.propertyChanged(this.propertyType, new QVariant());
    }
    else {
        this.propertyEditor.propertyChanged(this.propertyType, null);
    }

    this.propertyEditor.onlyChangesOverride = false;
};




/**
 * Internal helper class. Notified when indices of list properties are changed.
 */
function IndexWatcher(propertyEditor, sender, propertyType) {
    this.propertyEditor = propertyEditor;
    this.sender = sender;
    this.propertyType = propertyType;
}

/**
 * Called when the index of a list property has changed and the list value
 * needs to be changed to show the list entry at the new index.
 */
IndexWatcher.prototype.indexChanged = function(index) {
    var objectName = PropertyEditorImpl.getControlObjectName(this.propertyType);
    var control = this.propertyEditor.widget.findChild(objectName);
    this.propertyEditor.initNumberControls(objectName, this.propertyType, true, control, index);

    // changing the text of a math line edit resets its text color:
    // keep read-only values (e.g. spline knots) grayed out:
    if (this.propertyEditor.getPropertyAttributes(this.propertyType).isReadOnly()) {
        this.propertyEditor.makeReadOnly(control);
    }

    var indexControlObjectName =
        PropertyEditorImpl.getIndexControlObjectName(this.propertyType.getPropertyGroupTitle());
    var indexControl = this.propertyEditor.widget.findChild(indexControlObjectName);

    if (isNull(indexControl.controlNames)) {
        return;
    }

    var di = EAction.getDocumentInterface();
    if (isNull(di)) {
        return;
    }

    if (isNull(indexControl.controlNames[0]) || isNull(indexControl.controlNames[1])) {
        return;
    }

    var controlX = this.propertyEditor.widget.findChild(indexControl.controlNames[0]);
    var controlY = this.propertyEditor.widget.findChild(indexControl.controlNames[1]);

    if (isNull(controlX) || isNull(controlY)) {
        return;
    }

    var x = controlX.getValue();
    var y = controlY.getValue();

    var view = di.getLastKnownViewWithFocus();
    if (isNull(view)) {
        return;
    }


    // preview position in drawing:
    di.clearPreview();
    var r = view.mapDistanceFromView(10);
    di.addAuxShapeToPreview(new RCircle(new RVector(x, y), r));
    di.addAuxShapeToPreview(new RLine(new RVector(x-r, y), new RVector(x+r, y)));
    di.addAuxShapeToPreview(new RLine(new RVector(x, y-r), new RVector(x, y+r)));
    di.repaintViews();
};



/**
 * \class PropertyEditorImpl
 * \brief Property editor implementation.
 * \ingroup ecma_widgets
 */
function PropertyEditorImpl(basePath) {
    RPropertyEditor.call(this);

    if (isNull(basePath)) {
        // only used to initialize prototype for derived class:
        return;
    }

    this.setEntityTypeFilter(RS.EntityAll);
    this.widget = WidgetFactory.createWidget(basePath, "PropertyEditor.ui");
    this.basePath = basePath;

    this.colon = qsTr(":");

    this.widget.findChild("LabelLayer").text = RSettings.translate("REntity", "Layer") + this.colon;
    this.widget.findChild("LabelColor").text = RSettings.translate("REntity", "Color") + this.colon;
    this.widget.findChild("LabelLineweight").text = RSettings.translate("REntity", "Lineweight") + this.colon;
    this.widget.findChild("LabelLinetype").text = RSettings.translate("REntity", "Linetype") + this.colon;
    this.widget.findChild("LabelLinetypeScale").text = RSettings.translate("REntity", "Linetype Scale") + this.colon;
    this.widget.findChild("LabelDrawOrder").text = RSettings.translate("REntity", "Draw Order") + this.colon;
    this.widget.findChild("LabelHandle").text = RSettings.translate("REntity", "Handle") + this.colon;
    this.widget.findChild("LabelProtected").text = RSettings.translate("REntity", "Protected") + this.colon;

    var selectionCombo = this.widget.findChild("Selection");
    selectionCombo["activated(int)"].connect(this, this.filterChanged);
    selectionCombo.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
    selectionCombo.focusPolicy = Qt.ClickFocus;

    // initialize fixed general properties at the top:
    var layerCombo = this.widget.findChild("Layer");
    if (RSettings.isQt(6)) {
        var pw = new PropertyWatcher(this, layerCombo, REntity.PropertyLayer);
        layerCombo.textActivated.connect(pw, pw.propertyChanged);
    }
    else {
        layerCombo['activated(QString)'].connect(
                    new PropertyWatcher(this, layerCombo, REntity.PropertyLayer),
                    'propertyChanged');
    }

    layerCombo.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
    layerCombo.focusPolicy = Qt.ClickFocus;

    var colorCombo = this.widget.findChild("Color");
    if (RSettings.isQt(6)) {
        var pw = new PropertyWatcher(this, colorCombo, REntity.PropertyColor);
        colorCombo['activated(int)'].connect(pw, pw.propertyChanged);
    }
    else {
        colorCombo['activated(int)'].connect(
                    new PropertyWatcher(this, colorCombo, REntity.PropertyColor),
                    'propertyChanged');
    }
    colorCombo.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
    colorCombo.focusPolicy = Qt.ClickFocus;

    var lineweightCombo = this.widget.findChild("Lineweight");
    if (RSettings.isQt(6)) {
        var pw = new PropertyWatcher(this, lineweightCombo, REntity.PropertyLineweight);
        lineweightCombo['activated(int)'].connect(pw, pw.propertyChanged);
    }
    else {
        lineweightCombo['activated(int)'].connect(
                    new PropertyWatcher(this, lineweightCombo, REntity.PropertyLineweight),
                    'propertyChanged');
    }
    lineweightCombo.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
    lineweightCombo.focusPolicy = Qt.ClickFocus;

    var linetypeCombo = this.widget.findChild("Linetype");
    if (RSettings.isQt(6)) {
        var pw = new PropertyWatcher(this, linetypeCombo, REntity.PropertyLinetype);
        linetypeCombo['activated(int)'].connect(pw, pw.propertyChanged);
    }
    else {
        linetypeCombo['activated(int)'].connect(
                    new PropertyWatcher(this, linetypeCombo, REntity.PropertyLinetype),
                    'propertyChanged');
    }
    linetypeCombo.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
    linetypeCombo.focusPolicy = Qt.ClickFocus;


    //var itemDelegate = new QStyledItemDelegate();
    //linetypeCombo.setItemDelegate(itemDelegate);
//    linetypeCombo.styleSheet = ""
//        + "QComboBox QAbstractItemView::text "
//        + "{ "
//        + "  image-position: bottom center; "
//        + "  image: url(:/scripts/Pro/File/SvgExport/SvgExport.svg)"
//        + "}"
//        + "QComboBox QAbstractItemView::item "
//        + "{ "
//        + "  min-height: 50px; "
//        + "  image-position: bottom center; "
//        + "  image: url(:/scripts/Pro/File/SvgExport/SvgExport.svg)"
//        + "}";


    var linetypeScaleEdit = this.widget.findChild("LinetypeScale");
    if (RSettings.isQt(6)) {
        var pw = new PropertyWatcher(this, linetypeScaleEdit, REntity.PropertyLinetypeScale);
        linetypeScaleEdit.editingFinished.connect(pw, pw.propertyChanged);
    }
    else {
        linetypeScaleEdit.editingFinished.connect(
                    new PropertyWatcher(this, linetypeScaleEdit, REntity.PropertyLinetypeScale),
                    'propertyChanged');
    }


    var drawOrderEdit = this.widget.findChild("DrawOrder");
    if (RSettings.isQt(6)) {
        var pw = new PropertyWatcher(this, drawOrderEdit, REntity.PropertyDrawOrder);
        drawOrderEdit.editingFinished.connect(pw, pw.propertyChanged);
    }
    else {
        drawOrderEdit.editingFinished.connect(
                    new PropertyWatcher(this, drawOrderEdit, REntity.PropertyDrawOrder),
                    'propertyChanged');
    }

    this.geometryGroup = undefined;
    this.childGroup = undefined;
    this.customGroup = undefined;
    this.onlyChangesOverride = undefined;
    // signature of the property structure currently shown (see getStructureKey):
    this.structureKey = undefined;
    // onlyChanges value used by the last call to updateGui:
    this.effectiveOnlyChanges = undefined;
}

PropertyEditorImpl.prototype = new RPropertyEditor();

/**
 * \return True if the given custom property should not be shown in the custom properties group.
 * Can be overridden by derived property editors to hide internal properties.
 */
PropertyEditorImpl.prototype.isCustomPropertyHidden = function(propertyTypeId) {
    return false;
};

/**
 * Implementation from RPropertyEditor to update the property editor GUI.
 */
/**
 * Adds the given widget to the given grid layout and shows it immediately.
 *
 * Qt shows widgets that are added to an already visible parent delayed
 * (through a queued event). If the property editor is repainted before
 * that event is processed, the new widgets are missing from that frame
 * which appears as flickering. Showing the widget right away avoids this.
 *
 * \internal
 */
PropertyEditorImpl.addToGrid = function(gridLayout, widget, row, col, rowSpan, colSpan) {
    if (isNull(gridLayout) || isNull(widget)) {
        return;
    }

    if (isNull(rowSpan) || isNull(colSpan)) {
        gridLayout.addWidget(widget, row, col);
    }
    else {
        gridLayout.addWidget(widget, row, col, rowSpan, colSpan);
    }
    widget.show();
};

/**
 * Destroys all child widgets of the given group box but keeps its layout.
 * \internal
 */
PropertyEditorImpl.clearGroup = function(groupBox) {
    if (isNull(groupBox)) {
        return;
    }

    var children = groupBox.children();
    for (var i=0; i<children.length; i++) {
        var child = children[i];
        if (isNull(child)) {
            // don't destroy wrapper attached to the group box (QGroupBox_Wrapper):
            continue;
        }
        if (isOfType(child, QGridLayout)) {
            // don't destroy layout:
            continue;
        }

        destr(child);
    }
};

/**
 * Sets the given combo box items (texts and data) if they differ from
 * the items currently shown. Avoids clearing and refilling the combo box
 * on every update.
 * \internal
 */
PropertyEditorImpl.setComboItems = function(combo, texts, datas) {
    var i;
    var same = (combo.count===texts.length);
    for (i=0; same && i<texts.length; i++) {
        if (combo.itemText(i)!==texts[i]) {
            same = false;
            break;
        }
        var d = combo.itemData(i);
        if (isNull(datas[i])) {
            if (!isNull(d)) {
                same = false;
            }
        }
        else if (isNull(d) || d!==datas[i]) {
            same = false;
        }
    }

    if (same) {
        return;
    }

    combo.clear();
    for (i=0; i<texts.length; i++) {
        if (isNull(datas[i])) {
            combo.addItem(texts[i]);
        }
        else {
            combo.addItem(texts[i], datas[i]);
        }
    }
};

/**
 * \return Signature of the structure of the properties currently held by this
 * property editor (entity types, groups, property titles, list lengths,
 * attributes that affect which controls are created) but not the property values.
 *
 * If the structure has not changed since the property editor was last built,
 * the existing controls are updated in place instead of rebuilding
 * the property editor (which resets focus, scroll position and may flicker).
 *
 * Custom properties are not part of the signature since their controls are
 * always rebuilt.
 */
PropertyEditorImpl.prototype.getStructureKey = function(groups) {
    var key = [];

    var types = this.getTypes().slice();
    types.sort(function(a,b) { return a-b; });
    key.push("types:" + types.join(","));
    key.push("z:" + RSettings.getBoolValue("PropertyEditor/ShowZCoordinates", false));
    key.push("xdata:" + RSettings.isXDataEnabled());
    key.push("addcustom:" + RSettings.getBoolValue("PropertyEditor/AddCustomProperties", true));

    for (var gi=0; gi<groups.length; gi++) {
        var group = groups[gi];
        key.push("g:" + group);

        var titles = this.getPropertyTitles(group);
        for (var pi=0; pi<titles.length; pi++) {
            var title = titles[pi];
            var propertyTypeId = RPropertyTypeId.getPropertyTypeId(group, title);
            if (propertyTypeId.getId()===-1) {
                // custom property: always rebuilt:
                continue;
            }

            var value = this.getPropertyValue(group, title);
            var attributes = this.getPropertyAttributes(group, title);

            var k = "p:" + title;
            if (isNull(value)) {
                k += ":null";
            }
            else if (isArray(value)) {
                k += ":list" + value.length;
            }
            else {
                k += ":" + typeof(value);
            }
            if (attributes.isList()) {
                k += ":L";
            }
            if (attributes.isInvisible()) {
                k += ":I";
            }
            if (attributes.isOnRequest()) {
                k += ":R";
            }
            if (attributes.isDimensionLabel()) {
                k += ":D";
            }
            k += ":" + attributes.getLabel();
            key.push(k);
        }
    }

    return key.join("\n");
};

/**
 * Activates the layout of the property editor and processes pending layout
 * requests, so that the geometry of all controls is final before the widget
 * is repainted.
 * \internal
 */
PropertyEditorImpl.prototype.activateLayout = function() {
    var scrollArea = this.widget.findChild("ScrollArea");
    if (!isNull(scrollArea)) {
        var layout = scrollArea.layout();
        if (!isNull(layout)) {
            layout.activate();
        }
    }

    if (typeof(QCoreApplication)!=="undefined" && isFunction(QCoreApplication.sendPostedEvents)) {
        // process pending layout requests (scroll area contents, group boxes):
        QCoreApplication.sendPostedEvents(undefined, QEvent.LayoutRequest.valueOf());
        // the scroll area shows / hides its scroll bars through a queued
        // connection (QAbstractScrollArea::_q_showOrHideScrollBars):
        // process that now, so the viewport has its final size:
        QCoreApplication.sendPostedEvents(this.widget, QEvent.MetaCall.valueOf());
        QCoreApplication.sendPostedEvents(undefined, QEvent.LayoutRequest.valueOf());
    }
};

/**
 * Implementation from RPropertyEditor to update the property editor GUI.
 *
 * \param onlyChanges True to update the values of the existing controls only.
 * Note that a full update (onlyChanges = false) is automatically turned into an
 * update of the existing controls if the structure of the properties has not
 * changed (see getStructureKey). Derived classes that extend the GUI after
 * calling this function can find the effective value in this.effectiveOnlyChanges.
 */
PropertyEditorImpl.prototype.updateGui = function(onlyChanges) {
    if (!isNull(this.onlyChangesOverride)) {
        onlyChanges = this.onlyChangesOverride;
        this.onlyChangesOverride = undefined;
    }

    var groups = this.getGroupTitles();

    var structureKey = undefined;
    if (groups.length!==0) {
        if (!onlyChanges) {
            structureKey = this.getStructureKey(groups);
            if (!isNull(this.geometryGroup) && !isNull(this.structureKey) && this.structureKey===structureKey) {
                // same entity types and properties as currently shown:
                // update existing controls in place instead of rebuilding
                // (keeps focus, scroll position and does not flicker):
                onlyChanges = true;
            }
        }
        else if (isNull(this.geometryGroup) || isNull(this.structureKey)) {
            // nothing to update, build from scratch:
            onlyChanges = false;
            structureKey = this.getStructureKey(groups);
        }
    }

    this.effectiveOnlyChanges = onlyChanges;

    // no repaints until the GUI is completely updated:
    this.widget.updatesEnabled = false;
    try {
        this.updateGuiControls(onlyChanges, groups, structureKey);
        // derived property editors add their own controls here,
        // while repaints are still disabled:
        this.updateGuiExtension(onlyChanges);
        this.showPendingWidgets();
    }
    finally {
        // make sure that the geometry of all controls is final before repainting:
        this.activateLayout();
        this.widget.updatesEnabled = true;
    }
};

/**
 * Hook for derived property editors to add or update their own controls.
 * Called by updateGui after the standard controls have been updated and
 * while repaints are disabled. Widgets added to the group boxes are shown
 * and laid out together with the standard controls (no flicker).
 *
 * \param onlyChanges True if only the values of existing controls
 * were updated (property structure unchanged), false if the group boxes
 * were rebuilt and controls need to be created.
 */
PropertyEditorImpl.prototype.updateGuiExtension = function(onlyChanges) {
    // nothing to do in the base class
};

/**
 * Shows all widgets in the property groups that have not been shown yet.
 *
 * Qt shows widgets added to a visible parent delayed (queued event).
 * Until then, the layout ignores them and they are painted at their default
 * position and size as soon as they appear. Showing them right away makes
 * sure the layout is final before the property editor is repainted.
 * \internal
 */
PropertyEditorImpl.prototype.showPendingWidgets = function() {
    var groups = [this.geometryGroup, this.childGroup, this.customGroup];
    for (var gi=0; gi<groups.length; gi++) {
        var groupBox = groups[gi];
        if (isNull(groupBox)) {
            continue;
        }
        var children = groupBox.children();
        for (var i=0; i<children.length; i++) {
            var child = children[i];
            if (isNull(child) || !isFunction(child.isHidden) || !isFunction(child.show)) {
                continue;
            }
            if (child.isHidden()) {
                child.show();
            }
        }
    }
};

/**
 * Updates or rebuilds the controls of the property editor.
 * Called by updateGui with repaints disabled.
 *
 * \param onlyChanges True to update values of existing controls only.
 * \param groups Property groups as returned by getGroupTitles().
 * \param structureKey Signature of the property structure (see getStructureKey) or undefined.
 * \internal
 */
PropertyEditorImpl.prototype.updateGuiControls = function(onlyChanges, groups, structureKey) {
    var row;
    var i;

    var selectionCombo = this.widget.findChild("Selection");

    var generalGroup = this.widget.findChild("General");
    var layerCombo = this.widget.findChild("Layer");
    var colorCombo = this.widget.findChild("Color");
    var lineweightCombo = this.widget.findChild("Lineweight");
    var linetypeCombo = this.widget.findChild("Linetype");
    var doc = EAction.getDocument();
    linetypeCombo.init(isNull(doc) ? null : doc);

    var linetypeScaleEdit = this.widget.findChild("LinetypeScale");
    var drawOrderEdit = this.widget.findChild("DrawOrder");
    var handleEdit = this.widget.findChild("Handle");
    this.makeReadOnly(handleEdit);
    var protectedLabel = this.widget.findChild("LabelProtected");
    var protectedCombo = this.widget.findChild("Protected");
    this.makeReadOnly(protectedCombo);

    // comment out to to inspect protected property (debugging):
    protectedLabel.visible = false;
    protectedCombo.visible = false;

    var scrollArea = this.widget.findChild("ScrollArea");
    var layout = scrollArea.layout();

    // no properties to show or 'No Selection' chosen:
    if (groups.length===0 /*|| selectionCombo.currentIndex===0*/) {
        this.destroyGroups();
        this.structureKey = undefined;

        PropertyEditorImpl.setComboItems(selectionCombo, [qsTr("No Selection")], [undefined]);
        layerCombo.clear();
        colorCombo.currentIndex = 0;
        lineweightCombo.currentIndex = 0;
        linetypeCombo.currentIndex = 0;
        linetypeScaleEdit.text = "";
        drawOrderEdit.text = "";
        handleEdit.text = "";
        protectedCombo.clear();
        generalGroup.enabled = false;
        return;
    }

    var gridLayoutGeometry = undefined;
    var gridLayoutChild = undefined;
    var gridLayoutCustom = undefined;

    if (!onlyChanges) {
        this.destroyGroups();

        // create geometry group box with grid layout:
        this.geometryGroup = new QGroupBox(qsTr("Specific Properties"), this.widget);
        this.geometryGroup.objectName = "GeometryGroup";
        layout.insertWidget(2, this.geometryGroup);

        // grid layout with three columns and N rows for N property controls:
        gridLayoutGeometry = new QGridLayout(this.geometryGroup);
        gridLayoutGeometry.setVerticalSpacing(2);
        gridLayoutGeometry.setHorizontalSpacing(2);
        gridLayoutGeometry.setContentsMargins(6,6,6,6);
        // label:
        gridLayoutGeometry.setColumnStretch(0,0);
        // control:
        gridLayoutGeometry.setColumnStretch(1,1);
        // control or additional controls (e.g. clear button for dimension label):
        gridLayoutGeometry.setColumnStretch(2,1);
        this.geometryGroup.setLayout(gridLayoutGeometry);
        // show now (Qt would show the group box delayed, causing a flicker):
        this.geometryGroup.show();

        // child properties
        // (block attributes shown when block reference is selected):
        // create child property group box with grid layout:
        this.childGroup = new QGroupBox(qsTr("Dependent Entities"), this.widget);
        this.childGroup.objectName = "ChildGroup";
        layout.insertWidget(3, this.childGroup);

        // grid layout with four columns and N rows for N property controls:
        // (the fourth column is for the 'remove property' button)
        gridLayoutChild = new QGridLayout(this.childGroup);
        gridLayoutChild.setVerticalSpacing(2);
        gridLayoutChild.setColumnStretch(0,0);
        gridLayoutChild.setColumnStretch(1,1);
        gridLayoutChild.setColumnStretch(2,0);
        gridLayoutChild.setColumnStretch(3,0);
        this.childGroup.setLayout(gridLayoutChild);
        // only shown if there are dependent entities (see below):
        this.childGroup.visible = false;

        // custom properties:
        if (RSettings.isXDataEnabled()) {
            // create custom property group box with grid layout:
            this.customGroup = new QGroupBox(qsTr("Custom"), this.widget);
            //this.customGroup.objectName = "CustomGroup";
            layout.insertWidget(4, this.customGroup);

            // grid layout with four columns and N rows for N property controls:
            // (the fourth column is for the 'remove property' button)
            gridLayoutCustom = new QGridLayout(this.customGroup);
            gridLayoutCustom.setVerticalSpacing(2);
            gridLayoutCustom.setColumnStretch(0,0);
            gridLayoutCustom.setColumnStretch(1,1);
            gridLayoutCustom.setColumnStretch(2,0);
            gridLayoutCustom.setColumnStretch(3,0);
            this.customGroup.setLayout(gridLayoutCustom);
            this.customGroup.show();
        }
    }
    else {
        if (!isNull(this.geometryGroup)) {
            gridLayoutGeometry = this.geometryGroup.layout();
        }
        if (!isNull(this.childGroup)) {
            gridLayoutChild = this.childGroup.layout();
        }
        if (!isNull(this.customGroup)) {
            gridLayoutCustom = this.customGroup.layout();
        }
    }

    // clear custom property group and child (block attributes) groups:
    // these are always rebuilt:
    PropertyEditorImpl.clearGroup(this.customGroup);
    PropertyEditorImpl.clearGroup(this.childGroup);

    var firstEntry = true;
    var gotLayerProperty = false;
    var gotLinetypeScaleProperty = false;
    var gotDrawOrderProperty = false;
    var gotChildProperty = false;

    // for all property groups:
    for (var gi=0; gi<groups.length; ++gi) {
        var group = groups[gi];
        //qDebug("group: ", group);

        // for all properties in that group:
        var titles = this.getPropertyTitles(group);
        for (var pi=0; pi<titles.length; ++pi) {
            var title = titles[pi];
            //qDebug("  title: ", title);

            var value = this.getPropertyValue(group, title);

            //qDebug("    value: ", value);

            var attributes = this.getPropertyAttributes(group, title);
            //var propertyTypeId = attributes.getPropertyTypeId();
            var propertyTypeId = RPropertyTypeId.getPropertyTypeId(group, title);

            var onlyChangesProp = onlyChanges;

            // don't use isCustom here:
            if (propertyTypeId.getId()===-1) {
                // property is custom property
                // make sure it knows it's titles, etc:
                propertyTypeId.setCustomPropertyTitle(group);
                propertyTypeId.setCustomPropertyName(title);
                onlyChangesProp = false;
            }

            //qDebug("isMixed: ", attributes.isMixed());

            if (isNull(value)) {
                // invalid value means no property found:
                continue;
            }

//            qDebug("\tproperty: ", title, ": ", value);
//            qDebug("\tproperty type id: ", propertyTypeId);

            // ignore entity type:
            if (propertyTypeId.getId()===REntity.PropertyType.getId()) {
                // ignore
            }

            // ignore block ID:
            else if (propertyTypeId.getId()===REntity.PropertyBlock.getId()) {
                // ignore
            }

            // layer:
            else if (propertyTypeId.getId()===REntity.PropertyLayer.getId()) {
                this.initControls(propertyTypeId, true, layerCombo);
                gotLayerProperty = true;
            }

            // color:
            else if (propertyTypeId.getId()===REntity.PropertyColor.getId()) {
                this.initControls(propertyTypeId, true, colorCombo);
            }

            // lineweight:
            else if (propertyTypeId.getId()===REntity.PropertyLineweight.getId()) {
                this.initControls(propertyTypeId, true, lineweightCombo);
            }

            // linetype:
            else if (propertyTypeId.getId()===REntity.PropertyLinetype.getId()) {
                this.initControls(propertyTypeId, true, linetypeCombo);
            }

            // linetype scale:
            else if (propertyTypeId.getId()===REntity.PropertyLinetypeScale.getId()) {
                this.initControls(propertyTypeId, true, linetypeScaleEdit);
                gotLinetypeScaleProperty = true;
            }

            // draw order:
            else if (propertyTypeId.getId()===REntity.PropertyDrawOrder.getId()) {
                this.initControls(propertyTypeId, true, drawOrderEdit);
                gotDrawOrderProperty = true;
            }

            // handle:
            else if (propertyTypeId.getId()===RObject.PropertyHandle.getId()) {
                this.initControls(propertyTypeId, true, handleEdit);
            }

            // protected:
            else if (propertyTypeId.getId()===RObject.PropertyProtected.getId()) {
                this.initControls(propertyTypeId, true, protectedCombo);
            }

            // other properties:
            else {
                var gridLayout = undefined;
                var groupBox = undefined;
                if (propertyTypeId.isCustom()) {
                    // custom property hidden by derived property editor (e.g. internal properties):
                    if (this.isCustomPropertyHidden(propertyTypeId)) {
                        continue;
                    }

                    // block reference attributes:
                    if (propertyTypeId.getCustomPropertyTitle()==="Attributes") {
                        gridLayout = gridLayoutChild;
                        groupBox = this.childGroup;
                        // only show group with dependent entities if needed:
                        gotChildProperty = true;
                    }
                    // custom properties:
                    else {
                        gridLayout = gridLayoutCustom;
                        groupBox = this.customGroup;
                    }
                }
                // geometric properties:
                else {
                    gridLayout = gridLayoutGeometry;
                    groupBox = this.geometryGroup;
                }

                // for the first property of a new property group,
                // add group title and index controls if the property is a list:
                if (pi===0 && !isNull(gridLayout) && !isNull(groupBox)) {
                    // create group label:
                    if (!onlyChangesProp && group.length!==0 &&
                        // situation with two splines, one with fit points,
                        // one with control points: no group label for fit points:
                        attributes.isList()===isArray(value)) {

                        var groupLabel = new QLabel(RSettings.translate("REntity", group), groupBox);
                        groupLabel.styleSheet = "margin-bottom:0px;font-weight:bold;";
                        if (!firstEntry) {
                            groupLabel.styleSheet += "margin-top:0px;";
                            firstEntry = false;
                        }
                        PropertyEditorImpl.addToGrid(gridLayout, groupLabel, gridLayout.rowCount(),0, 1,3);
                    }

                    // if property is a list, add list index control:
                    if (!onlyChangesProp && attributes.isList()) {
                        row = gridLayout.rowCount();
                        var indexLabel = new QLabel(qsTr("Index"), groupBox);
                        indexLabel.alignment = Qt.AlignRight | Qt.AlignVCenter;
                        PropertyEditorImpl.addToGrid(gridLayout, indexLabel, row,0);
                        var indexControl = new QSpinBox(groupBox);
                        indexControl.setRange(0, value.length-1);
                        indexControl.objectName = PropertyEditorImpl.getIndexControlObjectName(group);
                        //gridLayout.addWidget(indexControl, row,1, 1,2);
                        PropertyEditorImpl.addToGrid(gridLayout, indexControl, row,1);
                        var totalLabel = new QLabel("(%1)".arg(value.length), groupBox);
                        PropertyEditorImpl.addToGrid(gridLayout, totalLabel, row,2);
                    }
                }

                var controls = undefined;
                if (!isNull(gridLayout)) {
                    // don't display any Z values or polyline elevation:
                    var hide = false;
                    if (!propertyTypeId.isCustom()) {
                        if (RSettings.getBoolValue("PropertyEditor/ShowZCoordinates", false)===false) {
                            if (title===RPolylineEntity.PropertyVertexNZ.getPropertyTitle() ||
                                title===RPolylineEntity.PropertyElevation.getPropertyTitle()) {
                                hide = true;
                            }
                        }
                    }

                    if (hide) {
                        controls = undefined;
                    }
                    else {
                        controls = this.initControls(propertyTypeId, onlyChangesProp);
                    }
                }

                // add property name and controls to layout:
                if (!onlyChangesProp) {
                    if (!isNull(controls) && !isNull(gridLayout)) {
                        row = gridLayout.rowCount();
                        var localTitle = title;
                        if (propertyTypeId.isCustom() && group!==RSettings.getAppId() &&
                            propertyTypeId.getCustomPropertyTitle()!=="Attributes") {

                            var pos = title.indexOf("_");
                            if (pos!==-1) {
                                localTitle = title.mid(pos+1);
                            }
                        }
                        else {
                            localTitle = RSettings.translate("REntity", title);
                        }

                        var l = attributes.getLabel();
                        if (l.length>0) {
                            localTitle = l;
                        }

                        var label = new QLabel(localTitle + this.colon, groupBox);
                        label.textInteractionFlags = Qt.TextSelectableByMouse;
                        label.alignment = Qt.AlignRight | Qt.AlignVCenter;

                        PropertyEditorImpl.addToGrid(gridLayout, label, row,0);
                        if (controls.length===1) {
                            PropertyEditorImpl.addToGrid(gridLayout, controls[0], row,1, 1,2);
                        }
                        else if (controls.length===2) {
                            PropertyEditorImpl.addToGrid(gridLayout, controls[0], row,1);
                            PropertyEditorImpl.addToGrid(gridLayout, controls[1], row,2);
                        }

                        // 'remove custom property' button:
                        if (propertyTypeId.isCustom() && !isNull(gridLayoutCustom) &&
                            group===RSettings.getAppId() && !attributes.isUndeletable()) {

                            var removeCustomPropertyButton = new QToolButton(this.widget);
                            removeCustomPropertyButton.icon = new QIcon(autoPath(this.basePath + "/RemoveCustomProperty.svg"));
                            removeCustomPropertyButton.iconSize = new QSize(12,12);
                            removeCustomPropertyButton.toolTip = qsTr("Remove this property from selected objects");
                            var name = propertyTypeId.getCustomPropertyName();
                            removeCustomPropertyButton.objectName = "DeleteCustomProperty" + name;
                            //qDebug("adding button to remove custom property named: ", name);
                            var pw = new PropertyWatcher(this, removeCustomPropertyButton, propertyTypeId);
                            removeCustomPropertyButton.clicked.connect(pw, pw.propertyRemoved);
                            PropertyEditorImpl.addToGrid(gridLayoutCustom, removeCustomPropertyButton, row,3);
                        }

                        firstEntry = false;
                    }
                }
            }
        }
    }

    // only show group with dependent entities if needed:
    if (!isNull(this.childGroup) && this.childGroup.visible!==gotChildProperty) {
        this.childGroup.visible = gotChildProperty;
    }

    // enable / disable used / unused fixed controls
    var w;
    this.widget.findChild("LabelLayer").enabled = gotLayerProperty;
    w = this.widget.findChild("Layer");
    w.enabled = gotLayerProperty;
    if (!gotLayerProperty) {
        w.currentIndex = -1;
    }

    var gl = this.widget.findChild("General");
    if (!isNull(gl)) {
        var l = gl.layout();
        if (!isNull(l)) {
            var li = l.itemAtPosition(0, 2);
            if (!isNull(li)) {
                w = li.widget();
                if (!isNull(w)) {
                    w.enabled = gotLayerProperty;
                }
            }
        }
    }

    this.widget.findChild("LabelLinetypeScale").enabled = gotLinetypeScaleProperty;
    w = this.widget.findChild("LinetypeScale");
    w.enabled = gotLinetypeScaleProperty;
    w.setTextColor(false);
    if (!gotLinetypeScaleProperty) {
        w.text = "";
    }
    this.widget.findChild("LabelDrawOrder").enabled = gotDrawOrderProperty;
    w = this.widget.findChild("DrawOrder");
    w.enabled = gotDrawOrderProperty;
    if (!gotDrawOrderProperty) {
        w.text = "";
    }

    // update selection combo box at the top for entity filters
    // (only refilled if the entries have changed):
    var types = this.getTypes();
    var totalCount = 0;
    var comboTexts = [];
    var comboDatas = [];
    for (var ti=0; ti<types.length; ti++) {
        var type = types[ti];
        var typeCount = this.getTypeCount(type);
        totalCount += typeCount;

        //qDebug("type: ", type, " / count: ", typeCount);
        comboTexts.push(entityTypeToString(type) + " [" + typeCount + "]");
        comboDatas.push(type);
    }
    if (types.length!==1) {
        // TODO: add at 0 if 'no selection' item present at 0:
        comboTexts.unshift(qsTr("All") + " (" + totalCount + ")");
        comboDatas.unshift(RS.EntityAll);
    }
    PropertyEditorImpl.setComboItems(selectionCombo, comboTexts, comboDatas);

    var index = selectionCombo.findData(this.getEntityTypeFilter());
    if (index===-1) {
        // TODO: change to 1 if 'no selection' item present at 0:
        selectionCombo.currentIndex = 0;
    }
    else {
        selectionCombo.currentIndex = index;
    }

    generalGroup.enabled = true;
    if (!isNull(this.geometryGroup)) {
        this.geometryGroup.enabled = true;
    }

    // add custom property button:
    if (!isNull(gridLayoutCustom)) {
        if (RSettings.isXDataEnabled() && RSettings.getBoolValue("PropertyEditor/AddCustomProperties", true)!==false) {
            var addCustomPropertyButton = new QToolButton(this.widget);
            addCustomPropertyButton.icon = new QIcon(autoPath(this.basePath + "/AddCustomProperty.svg"));
            addCustomPropertyButton.iconSize = new QSize(12,12);
            addCustomPropertyButton.toolTip = qsTr("Add custom property to selected objects");
            addCustomPropertyButton.objectName = "AddCustomProperty";
            addCustomPropertyButton.clicked.connect(this, this.addCustomProperty);
            PropertyEditorImpl.addToGrid(gridLayoutCustom, addCustomPropertyButton, gridLayoutCustom.rowCount(),3, 1,1);
        }
    }

    if (!onlyChanges) {
        this.structureKey = structureKey;
    }
};

/**
 * Destroys the group boxes for specific, dependent and custom properties.
 * \internal
 */
PropertyEditorImpl.prototype.destroyGroups = function() {
    if (!isNull(this.geometryGroup)) {
        destr(this.geometryGroup);
        this.geometryGroup = undefined;
    }
    if (!isNull(this.childGroup)) {
        destr(this.childGroup);
        this.childGroup = undefined;
    }
    if (!isNull(this.customGroup)) {
        destr(this.customGroup);
        this.customGroup = undefined;
    }
};

/**
 * Initializes a control for the given property.
 *
 * \param propertyTypeId The property the returned control edits.
 * \param onlyChanges Control already exists and only need to be re-initialized.
 * \param control The control to initialize if it is already known by the caller.
 *
 * \return The control(s) as array.
 */
PropertyEditorImpl.prototype.initControls = function(propertyTypeId, onlyChanges, control) {
    var value = this.getAdjustedPropertyValue(propertyTypeId);
    var attributes = this.getPropertyAttributes(propertyTypeId);
    var controls;

    // used for custom properties only:
    // invisible flag of other properties is handled in RPropertyEditor:
    if (attributes.isInvisible()) {
        return undefined;
    }

    var objectName = PropertyEditorImpl.getControlObjectName(propertyTypeId);
    if (isNull(control) && onlyChanges) {
        // find existing control:
        control = this.widget.findChild(objectName);
        if (isNull(control)) {
            // no control available for this property (e.g. fit point of spline with control points):
            return undefined;
        }
    }

    // property available on request:
    // add button to request all properties:
    if (attributes.isOnRequest()) {
        var requestAllButton = new QToolButton(this.geometryGroup);
        requestAllButton.objectName = objectName + "_request";
        requestAllButton.text = qsTr("Show");
        requestAllButton.toolTip = qsTr("Show all properties");
        requestAllButton.clicked.connect(this, this.requestAllProperties);
        requestAllButton.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Preferred);

        return new Array(requestAllButton);
    }


    // Layer:
//    if (propertyTypeId.getId()===REntity.PropertyLayer.getId()) {
//        WidgetFactory.initLayerCombo(control, EAction.getDocument());
//    }

    // Horizontal alignment: combo box:
    //else
    if (propertyTypeId.getId()===RTextEntity.PropertyHAlign.getId()) {
        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control, [], []);
    }

    // Vertical alignment: combo box:
    else if (propertyTypeId.getId()===RTextEntity.PropertyVAlign.getId()) {
        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control, [], []);
    }

    // Polyline orientation: combo box:
    else if (propertyTypeId.getId()===RPolylineEntity.PropertyOrientation.getId()) {
        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control, [], []);
    }

    // Arc dimension arc symbol type: combo box:
    else if (propertyTypeId.getId()===RDimArcLengthEntity.PropertyDimArcSymbolType.getId()) {
        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control, [], []);
    }

    // DIMLUNIT: combo box with DIMLUNIT choices:
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimlunit.getId() ||
             propertyTypeId.getId()===RDimensionEntity.PropertyDimtad.getId() ||
             //propertyTypeId.getId()===RDimensionEntity.PropertyDimdsep.getId() ||
             propertyTypeId.getId()===RDimensionEntity.PropertyDimzin.getId() ||
             propertyTypeId.getId()===RDimensionEntity.PropertyDimdec.getId() ||
             propertyTypeId.getId()===RDimensionEntity.PropertyDimaunit.getId() ||
             propertyTypeId.getId()===RDimensionEntity.PropertyDimazin.getId() ||
             propertyTypeId.getId()===RDimensionEntity.PropertyDimadec.getId()) {
        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control, [], []);
    }

    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimdsep.getId()) {
        controls = this.initStringControls(objectName, propertyTypeId, onlyChanges, control);
        //controls[0].maxLength = 1;
    }

    // Hatch pattern: combo box with hatch names:
    else if (propertyTypeId.getId()===RHatchEntity.PropertyPatternName.getId()) {
        var patternNames = undefined;
        if (RUnit.isMetric(EAction.getDocument().getUnit())) {
            patternNames = RPatternListMetric.getNames();
        }
        else {
            patternNames = RPatternListImperial.getNames();
        }

        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control,
                    patternNames);
    }

    // Block name: combo box with block names:
    else if (propertyTypeId.getId()===RBlockReferenceEntity.PropertyReferencedBlock.getId()) {
        var doc = EAction.getDocument();
        if (!isNull(doc)) {
            var blockNames = doc.getBlockNames();
            var filtered = [];
            for (var i=0; i<blockNames.length; i++) {
                var blockName = blockNames[i];
                if (!blockName.startsWith("*")) {
                    filtered.push(blockName);
                }
            }
            filtered.sort(Array.alphaNumericalSorter);
            controls = this.initChoiceControls(
                        objectName, propertyTypeId, onlyChanges, control,
                        filtered);
        }
        else {
            controls = this.initStringControls(objectName, propertyTypeId, onlyChanges, control);
        }
    }

    // Font: combo box with font names:
    else if (propertyTypeId.getId()===RTextEntity.PropertyFontName.getId()) {
//        var fontNames = undefined;
//        if (RUnit.isMetric(EAction.getDocument().getUnit())) {
//            patternNames = RPatternListMetric.getNames();
//        }
//        else {
//            patternNames = RPatternListImperial.getNames();
//        }

        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control);
    }

    // Text style: combo box with "Custom" (no text style, text with its own
    // formatting) and the names of all text styles of the drawing:
    else if (propertyTypeId.getId()===RTextBasedEntity.PropertyTextStyle.getId()) {
        if (!hasTextStyleSupport()) {
            // text styles are not available: property is not shown
            return undefined;
        }
        var textStyleNames = [ RTextBasedEntity.getCustomTextStyleLabel() ];
        var tsDoc = EAction.getDocument();
        if (!isNull(tsDoc)) {
            var tsNames = tsDoc.getTextStyleNames();
            tsNames.sort(Array.alphaNumericalSorter);
            textStyleNames = textStyleNames.concat(tsNames);
        }
        // names as item data: the property is set by name, which also
        // applies the values of the text style to the text:
        controls = this.initChoiceControls(
                    objectName, propertyTypeId, onlyChanges, control,
                    textStyleNames, textStyleNames);
    }

    // List:
    else if (getTypeOf(value)==="array") {
        var indexControlObjectName = PropertyEditorImpl.getIndexControlObjectName(propertyTypeId.getPropertyGroupTitle());
        var indexControl = this.widget.findChild(indexControlObjectName);
        if (!isNull(indexControl)) {
            var index = indexControl.value;
            controls = this.initNumberControls(objectName, propertyTypeId, onlyChanges, control, index);
            if (!onlyChanges) {
                var a;
                if (isNull(indexControl['controlNames'])) {
                    a = new Array(objectName);
                }
                else {
                    a = indexControl['controlNames'];
                    a.push(objectName);
                }
                indexControl.setProperty('controlNames', a);

                var iw = new IndexWatcher(this, indexControl, propertyTypeId)
                indexControl["valueChanged(int)"].connect(iw, iw.indexChanged);
            }
            else {
                // make sure that the values for the current list index are updated:
                indexControl.valueChanged(index);
            }
        }
    }

    // Number: math line edit:
    else if (!isComboBox(control) && typeof(value)==="number") {
        // TODO: handle int / double differently:
        controls = this.initNumberControls(objectName, propertyTypeId, onlyChanges, control);
    }

    // Boolean: combo box with Yes, No, *VARIES*:
    else if (typeof(value)==="boolean") {
        controls = this.initBooleanControls(objectName, propertyTypeId, onlyChanges, control);
    }

    // Choices: combo box:
    else if (attributes.hasChoices() || isComboBox(control)) {
        if (attributes.getStoreIndex()) {
            controls = this.initChoiceControls(objectName, propertyTypeId, onlyChanges, control, undefined, []);
        }
        else {
            controls = this.initChoiceControls(objectName, propertyTypeId, onlyChanges, control);
        }
    }

    // String: line edit:
    else if (typeof(value)==="string") {
        controls = this.initStringControls(objectName, propertyTypeId, onlyChanges, control);
        if (!onlyChanges) {
            if (attributes.isDimensionLabel()) {
                WidgetFactory.initLineEdit(controls[0], true);
                controls[0].placeholderText = qsTr("Auto");
            }
            else if (attributes.isLabel()) {
                if (!attributes.isReadOnly()) {
                    WidgetFactory.initLineEdit(controls[0], false);
                }
            }
        }
    }

    if (isNull(controls) || controls.length===0) {
        return undefined;
    }

    control = controls[0];

    if (attributes.isReadOnly()) {
        this.makeReadOnly(control);
    }
    else {
        this.makeReadWrite(control);
    }

    return controls;
};

/**
 * Initializes a number control (RMathLineEdit) for the given property.
 * \internal
 */
PropertyEditorImpl.prototype.initNumberControls = function(objectName, propertyTypeId, onlyChanges, control, index) {
    var document = EAction.getDocument();

    if (isNull(document)) {
        return;
    }

    var value = this.getAdjustedPropertyValue(propertyTypeId);
    if (isNumber(index)) {
        value = value[index];
    }
    var attributes = this.getPropertyAttributes(propertyTypeId);

    if (isNull(control)) {
        if (attributes.isScaleType() && !isNull(document)) {
            control = new RMathComboBox(this.geometryGroup);
            control.setScale(true, document.getUnit());
        }
        else {
            control = new RMathLineEdit(this.geometryGroup);
            if (attributes.isAngleType()) {
                control.setAngle(true);
            }
        }
        control.objectName = objectName;
    }

    var newText = "";
    if (attributes.isMixed()) {
        newText = PropertyEditor.varies;
    }
    else {
        if (!isNull(value)) {
            if (attributes.isAngleType()) {
                value = RMath.rad2deg(value);
            }

            var decimals = RSettings.getIntValue("PropertyEditor/Decimals", 8);
            if (decimals<0) {
                decimals = 0;
            }
            if (decimals>8) {
                decimals = 8;
            }

            if (RSettings.getBoolValue("PropertyEditor/FormatAsDecimal", false)!==true &&
                !attributes.isAngleType() &&
                !attributes.isAreaType() &&
                !attributes.isUnitLess() &&
                !attributes.isPercentage() &&
                !attributes.isScaleType()
                /*&&
                (document.getLinearFormat()===RS.Fractional ||
                 document.getLinearFormat()===RS.FractionalStacked)*/) {

                newText = RUnit.getLabel(value, document, decimals);

                if (document.getLinearFormat()===RS.Architectural ||
                    document.getLinearFormat()===RS.ArchitecturalStacked ||
                    document.getLinearFormat()===RS.Engineering) {

                    // show 3'-4" as 3' 4" to avoid ambiguous expressions:
                    newText = newText.replace("'-", "' ");
                }

            }
            else {
                newText = sprintf("%." + decimals + "f", value);
            }
        }
    }

    if (isOfType(control, RMathLineEdit) || isOfType(control, QLineEdit)) {
        if (control.text!==newText) {
            control.text = newText;
            if (!isNull(newText)) {
                control.setProperty("originalText", newText);
            }
            if (isFunction(control.clearError)) {
                control.clearError();
            }
        }
    }

    if (isOfType(control, RMathComboBox)) {
        if (control.currentText!==newText) {
            // TODO: try to set scale value
            // (note that 1" = 2" is the same as 6" = 1', so the conversion from scale notation to value is irreversible)
//            if (!isNull(value)) {
//                control.setValue(value);
//            }
//            else {
                control.currentText = newText;
//            }
            if (!isNull(newText)) {
                control.setProperty("originalText", newText);
            }
            if (isFunction(control.lineEdit().clearError)) {
                control.lineEdit().clearError();
            }
        }
    }

    if (attributes.isInteger()) {
        if (isOfType(control, RMathLineEdit)) {
            control.setInteger(true);
        }
    }

    if (!onlyChanges) {
        var lineEdit;
        if (isOfType(control, RMathComboBox)) {
            lineEdit = control.lineEdit();

            // don't trigger change on text changes (makes editing impossible):
//            control.editTextChanged.connect(
//                        new PropertyWatcher(this, control, propertyTypeId),
//                        'propertyChanged');
        }
        else {
            lineEdit = control;
        }

        var pw = new PropertyWatcher(this, control, propertyTypeId);
        lineEdit.editingFinished.connect(pw, pw.propertyChanged);
    }

    // move cursor to start if field is not being edited:
    if (!control.focus) {
        if (isOfType(control, RMathLineEdit)) {
            control.cursorPosition = 0;
        }
    }

    return new Array(control);
};

/**
 * Initializes a string control (QLineEdit) for the given property.
 * \internal
 */
PropertyEditorImpl.prototype.initStringControls = function(objectName, propertyTypeId, onlyChanges, control) {
    var value = this.getAdjustedPropertyValue(propertyTypeId);
    var attributes = this.getPropertyAttributes(propertyTypeId);
    //var editAsRichTextButton;
    var clearButton = undefined;

    if (isNull(control)) {
        control = new QLineEdit(value, this.geometryGroup);
        control.objectName = objectName;
        /*if (attributes.isRichText()) {
            editAsRichTextButton = new QToolButton(this.geometryGroup);
            editAsRichTextButton.iconSize = new QSize(12,12);
            var action = RGuiAction.getByScriptFile("scripts/Modify/EditText/EditText.js");
            action.setProperty("");
            editAsRichTextButton.setDefaultAction(action);
        }*/
    }

    if (attributes.isMixed()) {
        control.text = PropertyEditor.varies;
        // TODO: make sure that the start of the text is shown:
        //control.home(false);
    }
    else {
        if (control.text!=value) {
            control.text = value;
        }
    }

    if (!onlyChanges && attributes.isDimensionLabel()) {
        clearButton = new QToolButton(this.geometryGroup);
        clearButton.objectName = objectName + "_clear";
        clearButton.iconSize = new QSize(12,12);
        clearButton.icon = new QIcon(autoPath(this.basePath + "/Clear.svg"));
        clearButton.toolTip = qsTr("Use auto measurement");
        clearButton.clicked.connect(function() {
            control.text = "";
            control.editingFinished();
        });
    }

    if (!onlyChanges) {
        var pw = new PropertyWatcher(this, control, propertyTypeId);
        control.editingFinished.connect(pw, pw.propertyChanged);
    }

    // move cursor to start if field is not being edited:
    if (!control.focus) {
        control.cursorPosition = 0;
    }

    if (isNull(clearButton)) {
        return new Array(control);
    }
    else {
        return new Array(control, clearButton);
    }
};

/**
 * Initializes a boolean control (combo box with yes / no) for the given property.
 * \internal
 */
PropertyEditorImpl.prototype.initBooleanControls = function(objectName, propertyTypeId, onlyChanges, control) {
    var value = this.getAdjustedPropertyValue(propertyTypeId);
    var attributes = this.getPropertyAttributes(propertyTypeId);

    if (isNull(control)) {
        control = new QComboBox(this.geometryGroup);
        control.objectName = objectName;
        control.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
        control.focusPolicy = Qt.ClickFocus;
        control.minimumWidth = 50;
        control.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Preferred);
    }

    if (control.count<2) {
        control.addItem(qsTr("Yes"), true);
        control.addItem(qsTr("No"), false);
    }

    if (attributes.isMixed()) {
        if (control.findText(PropertyEditor.varies)===-1) {
            control.insertItem(0, PropertyEditor.varies, PropertyEditor.varies);
        }
        control.currentIndex = 0;
    }
    else {
        // not varies anymore:
        var variesIndex = control.findText(PropertyEditor.varies);
        if (variesIndex!==-1) {
            control.removeItem(variesIndex);
        }
        control.currentIndex = control.findData(value);
    }

    // read only:
    if (attributes.isReadOnly()) {
        control.enabled = false;
    }

    if (!onlyChanges) {
        var pw = new PropertyWatcher(this, control, propertyTypeId);
        control['activated(int)'].connect(pw, pw.propertyChanged);
    }

    return new Array(control);
};

/**
 * Registers a property whose value is a file name chosen from a list of
 * choices or from a file on disk (e.g. the surface textures of the
 * architecture smart objects: a texture from the textures directory or
 * any image file). Such properties get a file chooser button next to
 * their combo box (see initChoiceControls). Plugins register their
 * properties at startup.
 *
 * \param group Property group title (untranslated, e.g. "Wall").
 * \param title Property title (untranslated, e.g. "Inner Side Texture").
 * \param filter File dialog filter (e.g. "Image Files (*.png *.jpg)").
 * \param settingsKey Optional settings key the last directory is stored
 *      under (default: "PropertyEditor/FileChoicePath").
 */
PropertyEditor.registerFileChoiceProperty = function(group, title, filter, settingsKey) {
    PropertyEditor.getFileChoiceProperties()[group + "|" + title] = {
        filter : isNull(filter) ? qsTr("All Files") + " (*)" : filter,
        settingsKey : isNull(settingsKey) ? "PropertyEditor/FileChoicePath" : settingsKey
    };
};

/**
 * \return The registry of the file choice properties (key "group|title",
 * see registerFileChoiceProperty). Kept in a global variable so that it
 * survives this script being included again after a plugin registered
 * its properties.
 */
PropertyEditor.getFileChoiceProperties = function() {
    if (typeof(PropertyEditorFileChoiceProperties)==="undefined") {
        PropertyEditorFileChoiceProperties = {};
    }
    return PropertyEditorFileChoiceProperties;
};

/**
 * \return The registration of the given property (see
 * registerFileChoiceProperty) or undefined if the property is not a file
 * choice property.
 * \internal
 */
PropertyEditorImpl.prototype.getFileChoiceRegistration = function(propertyTypeId) {
    if (isNull(propertyTypeId)) {
        return undefined;
    }
    var key = propertyTypeId.getPropertyGroupTitle() + "|" + propertyTypeId.getPropertyTitle();
    return PropertyEditor.getFileChoiceProperties()[key];
};

/**
 * Creates the file chooser button of a file choice property (see
 * registerFileChoiceProperty): opens a file dialog and sets the chosen
 * file name as value of the property (the combo box lists the file name
 * until another choice is made).
 * \internal
 */
PropertyEditorImpl.prototype.createFileChoiceButton = function(objectName, propertyTypeId, control, registration) {
    var button = new QToolButton(this.geometryGroup);
    button.objectName = objectName + "_browse";
    button.iconSize = new QSize(12,12);
    var iconPath = autoIconPath("scripts/File/OpenFile/OpenFile.svg");
    if (!isNull(iconPath)) {
        button.icon = new QIcon(iconPath);
    }
    else {
        button.text = "...";
    }
    button.toolTip = qsTr("Choose file...");
    var pw = new PropertyWatcher(this, control, propertyTypeId);
    var settingsKey = registration.settingsKey;
    var filter = registration.filter;
    button.clicked.connect(function() {
        var lastDir = RSettings.getStringValue(settingsKey, RSettings.getDocumentsLocation());
        var fileName = QFileDialog.getOpenFileName(
            EAction.getMainWindow(), qsTr("Choose File"), lastDir, filter);
        if (isNull(fileName) || fileName.length===0) {
            return;
        }
        RSettings.setValue(settingsKey, new QFileInfo(fileName).absolutePath());
        if (control.findText(fileName)===-1) {
            control.addItem(fileName);
        }
        control.currentIndex = control.findText(fileName);
        pw.propertyChanged(fileName);
    });
    return button;
};

/**
 * Initializes a choice control (combo box) for the given property.
 * \internal
 */
PropertyEditorImpl.prototype.initChoiceControls = function(
    objectName, propertyTypeId, onlyChanges, control, choices, choicesData) {

    var i;

    var value = this.getAdjustedPropertyValue(propertyTypeId);
    var attributes = this.getPropertyAttributes(propertyTypeId);

    if (isNull(control)) {
        //if (propertyTypeId.getId()===RTextEntity.PropertyFontName.getId()) {
        if (attributes.isStyle()) {
//            control = new QComboBox(this.geometryGroup);
            control = new QFontComboBox(this.geometryGroup);
            //control.sizeAdjustPolicy = QComboBox.AdjustToContentsOnFirstShow;
            control.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Preferred);
            //control.maxWidth = 100;
            control.editable = false;
            control.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
            control.focusPolicy = Qt.ClickFocus;
            initFontComboBox(control);
            control.objectName = objectName;
            var pw = new PropertyWatcher(this, control, propertyTypeId);
            control.currentFontChanged.connect(pw, pw.propertyChanged);
        }
        else {
            control = new QComboBox(this.geometryGroup);
            control.installEventFilter(new REventFilter(QEvent.Wheel.valueOf(), true));
            control.focusPolicy = Qt.ClickFocus;
            control.minimumWidth = 50;
            control.setSizePolicy(QSizePolicy.Ignored, QSizePolicy.Preferred);

            control.objectName = objectName;

            if (isNull(choicesData)/* && propertyTypeId.getId()!==REntity.PropertyLayer.getId()*/) {
                var pw = new PropertyWatcher(this, control, propertyTypeId);
                if (RSettings.getQtVersion() >= 0x060000) {
                    control.textActivated.connect(pw, pw.propertyChanged);
                    //control.currentTextChanged.connect(pw, pw.propertyChanged);
                }
                else {
                    control['activated(QString)'].connect(pw, pw.propertyChanged);
                }
            }
            else {
                var pw = new PropertyWatcher(this, control, propertyTypeId);
                if (RSettings.getQtVersion() >= 0x060000) {
                    control.activated.connect(pw, pw.propertyChanged);
                    //control.currentIndexChanged.connect(pw, pw.propertyChanged);
                }
                else {
                    control['activated(int)'].connect(pw, pw.propertyChanged);
                }
            }
        }

    }

    // file name from the choices or from disk: file chooser button next to
    // the combo box (see registerFileChoiceProperty):
    var fileButton = undefined;
    if (!onlyChanges) {
        var fileChoice = this.getFileChoiceRegistration(propertyTypeId);
        if (!isNull(fileChoice)) {
            fileButton = this.createFileChoiceButton(objectName, propertyTypeId, control, fileChoice);
        }
    }

    //var signalsBlocked;

    if (propertyTypeId.getId()===REntity.PropertyLayer.getId()) {
        WidgetFactory.initLayerCombo(control, EAction.getDocument());
    }
    else if (propertyTypeId.getId()===RTextEntity.PropertyHAlign.getId()) {
        //signalsBlocked = control.blockSignals(true);
        WidgetFactory.initHAlignCombo(control);
        //control.blockSignals(signalsBlocked);
    }
    else if (propertyTypeId.getId()===RTextEntity.PropertyVAlign.getId()) {
        //signalsBlocked = control.blockSignals(true);
        WidgetFactory.initVAlignCombo(control);
        //control.blockSignals(signalsBlocked);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimlunit.getId()) {
        WidgetFactory.initDimlunitCombo(control);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimtad.getId()) {
        WidgetFactory.initDimtadCombo(control);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimzin.getId()) {
        WidgetFactory.initDimzinCombo(control);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimdec.getId()) {
        WidgetFactory.initDimdecCombo(control);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimaunit.getId()) {
        WidgetFactory.initDimaunitCombo(control);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimazin.getId()) {
        WidgetFactory.initDimazinCombo(control);
    }
    else if (propertyTypeId.getId()===RDimensionEntity.PropertyDimadec.getId()) {
        WidgetFactory.initDimadecCombo(control);
    }
    else if (propertyTypeId.getId()===RPolylineEntity.PropertyOrientation.getId()) {
        WidgetFactory.initOrientationCombo(control);
    }
    else if (propertyTypeId.getId()===RDimArcLengthEntity.PropertyDimArcSymbolType.getId()) {
        WidgetFactory.initArcSymbolTypeCombo(control);
    }
    else if (isOfType(control, QComboBox) /*&& propertyTypeId.getId()!==REntity.PropertyLayer.getId()*/) {
        control.clear();
        if (isNull(choices)) {
            if (attributes.isNumericallySorted()) {
                var cs = attributes.getChoices();
                cs.sort(function(a,b) { return parseInt(a) - parseInt(b) });
                control.addItems(cs);
            }
            else {
                if (isNull(choicesData)) {
                    control.addItems(attributes.getChoices());
                    control.model().sort(0);
                }
                else {
                    var ch = attributes.getChoices();
                    for (i=0; i<ch.length; ++i) {
                        // use choicesData as data of index if choicesData is empty:
                        control.addItem(ch[i], isNull(choicesData[i]) ? i : choicesData[i]);
                    }
                }
            }
        }
        else {
            if (isNull(choicesData)) {
                control.addItems(choices);
            }
            else {
                for (i=0; i<choices.length && i<choicesData.length; ++i) {
                    control.addItem(choices[i], choicesData[i]);
                }
            }
        }
    }

    // mixed:
    var variesIndex = control.findText(PropertyEditor.varies);
    if (attributes.isMixed()) {
        if (variesIndex!==-1) {
            control.currentIndex = variesIndex;
        }
        else {
            control.insertItem(0, PropertyEditor.varies, PropertyEditor.varies);
            control.currentIndex = 0;
        }
        return isNull(fileButton) ? [ control ] : [ control, fileButton ];
    }

    // not mixed anymore, remove mixed option:
    if (variesIndex!==-1) {
        control.removeItem(variesIndex);
    }

    // find out index of combo box for the given value:
    var index = -1;
    if (typeof(value)==="string") {
        index = control.findText(value);
        if (index===-1) {
            var i = parseInt(value);
            if (!isNaN(i) && i>=0 && i<control.count) {
                // value is the index of the combo box as string (from custom property of custom entity):
                index = i;
            }
            else {
                control.addItem(value);
                index = control.findText(value);
            }
        }
    }
    else {
        for (i=0; i<control.count; ++i) {
            var data = control.itemData(i);

            var match = false;

            // for some types (e.g. RColor, RLinetype), we have to use equals here:
            if (!isNull(data) && isFunction(data.equals)) {
                if (data.equals(value)) {
                    match = true;
                }
            }
            else {
                if (data===value) {
                    match = true;
                }
            }

            if (match) {
                index = i;
                break;
            }
        }
    }

    if (index===-1) {
        // handle custom color:
        if (isOfType(control, RColorCombo)) {
            control.setColor(value);
        }
        else if (isOfType(control, QFontComboBox)) {
            activateFont(control, value);
        }
        else if (isOfType(control, RLineweightCombo)) {
            // custom lineweight: default to ByLayer:
            control.currentIndex = 0;
        }
        else if (isOfType(control, RLinetypeCombo)) {
            // custom linetype: default to ByLayer:
            control.currentIndex = 0;
        }
        else {
            // custom something, cannot handle this:
        }
    }
    else {
        var signalsBlocked = control.blockSignals(true);

        control.currentIndex = index;
        control.blockSignals(signalsBlocked);

        if (isOfType(control, RColorCombo)) {
            // make sure color combo is aware of current (custom) color:
            control.setColor(value);
        }
    }

    return isNull(fileButton) ? [ control ] : [ control, fileButton ];
};

PropertyEditorImpl.getControlObjectName = function(propertyTypeId) {
    if (propertyTypeId.isCustom()) {
        return "Control" + propertyTypeId.getCustomPropertyName();
    }
    else {
        return "Control" + propertyTypeId.getId();
    }
};

PropertyEditorImpl.getIndexControlObjectName = function(group) {
    return "IndexControl" + group.replace(" ", "_");
};

/**
 * Called when user changes entity filter at the top of the property editor.
 */
PropertyEditorImpl.prototype.filterChanged = function() {
    var doc = EAction.getDocument();
    if (isNull(doc)) {
        return;
    }

    var selectionCombo = this.widget.findChild("Selection");
    var entityTypeFilter = selectionCombo.itemData(selectionCombo.currentIndex);
    if (isNull(entityTypeFilter)) {
        entityTypeFilter = RS.EntityAll;
    }

    this.updateFromDocumentNow(doc, false, entityTypeFilter, true);
};

/**
 * Called when the user requests all properties to be shown.
 */
PropertyEditorImpl.prototype.requestAllProperties = function() {
    var doc = EAction.getDocument();
    if (isNull(doc)) {
        return;
    }

    var selectionCombo = this.widget.findChild("Selection");
    var entityTypeFilter = selectionCombo.itemData(selectionCombo.currentIndex);
    if (isNull(entityTypeFilter)) {
        entityTypeFilter = RS.EntityAll;
    }

    this.updateFromDocumentNow(doc, false, entityTypeFilter, true, true);
};

PropertyEditorImpl.prototype.getAdjustedPropertyValue = function(propertyTypeId) {
    // show handle as hex representation (string):
    if (propertyTypeId.getId()===RObject.PropertyHandle.getId()) {
        var value = this.getPropertyValue(propertyTypeId);
        if (value===RObject.INVALID_HANDLE) {
            return "-";
        }
        return sprintf("0x%x", value);
    }

    return this.getPropertyValue(propertyTypeId);
};

/**
 * Make given control read-only and more visibly so.
 */
PropertyEditorImpl.prototype.makeReadOnly = function(control) {
    if (isNull(control)) {
        return;
    }

    RPropertyEditor.makeReadOnly(control, true);

    /*
    var p = control.palette;
    if (isNull(control.property("oriPalette"))) {
        control.setProperty("oriPalette", control.palette);
    }

    p.setColor(QPalette.Active, QPalette.Text, control.property("oriPalette").color(QPalette.Disabled, QPalette.WindowText));
    p.setColor(QPalette.Inactive, QPalette.Text, control.property("oriPalette").color(QPalette.Disabled, QPalette.WindowText));

//    if (RSettings.hasDarkGuiBackground()) {
//        p.setColor(QPalette.Base, new QColor("#0a0a0a"));
//    }
//    else {
//        p.setColor(QPalette.Base, new QColor("#eeeeee"));
//    }
    control.palette = p;
    */

    //control.readOnly = true;
    // leave enabled to allow copy / page (20140411):
    //control.enabled = false;
};

/**
 * Make given control read-write again.
 */
PropertyEditorImpl.prototype.makeReadWrite = function(control) {
    if (isNull(control)) {
        return;
    }

    RPropertyEditor.makeReadOnly(control, false);

//    var p = control.palette;
//    if (isNull(control.property("oriPalette"))) {
//        control.setProperty("oriPalette", control.palette);
//    }

//    p.setColor(QPalette.Active, QPalette.Text, control.property("oriPalette").color(QPalette.Active, QPalette.WindowText));
//    p.setColor(QPalette.Inactive, QPalette.Text, control.property("oriPalette").color(QPalette.Inactive, QPalette.WindowText));
////    //if (RSettings.hasDarkGuiBackground()) {
////        p.setColor(QPalette.Base, control.oriBase);
//////    }
//////    else {
//////        p.setColor(QPalette.Base, new QColor("#ffffff"));
//////    }
//    control.palette = p;

    //control.readOnly = false;

    control.enabled = true;
};

PropertyEditorImpl.prototype.addCustomProperty = function() {
    var dialog = WidgetFactory.createDialog(this.basePath, "AddCustomPropertyDialog.ui");

    var buttonBox = dialog.findChild("ButtonBox");
    buttonBox.button(QDialogButtonBox.Ok).enabled = false;

    var nameEdit = dialog.findChild("Name");
    var validator = createValidator("[^<>\\\\\":;\?\*|,=`]{1,255}", nameEdit);
    nameEdit.setValidator(validator);
    nameEdit.textChanged.connect(
        function(text) {
            buttonBox.button(QDialogButtonBox.Ok).enabled = !text.isEmpty();
        }
    );

    var valueEdit = dialog.findChild("Value");

    if (!dialog.exec()) {
        destrDialog(dialog);
        EAction.activateMainWindow();
        return;
    }

    var name = nameEdit.text;
    var value = valueEdit.text;

    // trigger change property operation for custom property:
    this.propertyChanged(new RPropertyTypeId(RSettings.getAppId(), name), value, this.getEntityTypeFilter());
    this.onlyChangesOverride = false;

    destrDialog(dialog);
    EAction.activateMainWindow();
};



function PropertyEditor(guiAction) {
    EAction.call(this, guiAction);
}

PropertyEditor.prototype = new EAction();

PropertyEditor.varies = qsTr("*VARIES*");

PropertyEditor.getPreferencesCategory = function() {
    return [ qsTr("Widgets", "PrefSectionTitle"), qsTr("Property Editor") ];
};

PropertyEditor.initPreferences = function(pageWidget, calledByPrefDialog, document) {
    var w = pageWidget.findChild("Decimals");
    w.addItem("0", 0);
    w.addItem("1 (1/2)", 1);
    w.addItem("2 (1/4)", 2);
    w.addItem("3 (1/8)", 3);
    w.addItem("4 (1/16)", 4);
    w.addItem("5 (1/32)", 5);
    w.addItem("6 (1/64)", 6);
    w.addItem("7 (1/128)", 7);
    w.addItem("8 (1/256)", 8);
    w.currentIndex = 8;

    // hide Qt 6 only options:
    if (RSettings.getQtVersion() < 0x060000) {
        var widgets = ["LazyUpdate", "LazyUpdateDelay_Label", "LazyUpdateDelay"];
        for (var i=0; i<widgets.length; i++) {
            w = pageWidget.findChild(widgets[i]);
            if (!isNull(w)) {
                w.visible = false;
            }
        }

    }
};

PropertyEditor.applyPreferences = function(doc, mdiChild) {
    var appWin = RMainWindowQt.getMainWindow();
    appWin.notifyPropertyListeners(EAction.getDocument());
};

/**
 * Shows, raises or hides the property editor:
 * - property editor hidden: show and raise the property editor
 * - property editor visible but stacked behind other dock widgets: raise the property editor
 * - property editor visible and on top of its stack or not stacked: hide the property editor
 */
PropertyEditor.prototype.beginEvent = function() {
    EAction.prototype.beginEvent.call(this);

    var appWin = RMainWindowQt.getMainWindow();
    var dock = appWin.findChild("PropertyEditorDock");
    if (!isNull(dock) && !RSettings.getOriginalArguments().contains("-no-show")) {
        if (!dock.visible) {
            // property editor is hidden: show it and raise it to the top of its stack:
            dock.visible = true;
            dock.raise();
        }
        else if (dock.visibleRegion().isEmpty()) {
            // property editor is visible but completely covered by other dock widgets
            // (tabbed dock widget which is not the current tab): raise it:
            dock.raise();
        }
        else {
            // property editor is visible and on top of its stack (or not stacked): hide it:
            dock.visible = false;
        }
    }
    var linetypeCombo = dock.findChild("Linetype");
    linetypeCombo.init(EAction.getDocument());

    appWin.notifyPropertyListeners(EAction.getDocument());
};

PropertyEditor.prototype.finishEvent = function() {
    EAction.prototype.finishEvent.call(this);

    var appWin = RMainWindowQt.getMainWindow();
    var dock = appWin.findChild("PropertyEditorDock");
    this.getGuiAction().setChecked(dock.visible);
};

/**
 * Static function to get current entity filter (useful when triggering actions which change properties).
 */
PropertyEditor.getEntityTypeFilter = function() {
    var appWin = EAction.getMainWindow();
    var widget = appWin.findChild("PropertyEditor");
    var selectionCombo = widget.findChild("Selection");
    return selectionCombo.itemData(selectionCombo.currentIndex);
};

/**
 * Static function to get current layer displayed in the property editor.
 */
PropertyEditor.getCurrentLayerName = function() {
    var appWin = EAction.getMainWindow();
    var widget = appWin.findChild("PropertyEditor");
    var layerCombo = widget.findChild("Layer");
    return layerCombo.itemText(layerCombo.currentIndex);
};

PropertyEditor.init = function(basePath) {
    var appWin = EAction.getMainWindow();

    var action = new RGuiAction(qsTr("Property Editor"), appWin);
    action.setRequiresDocument(false);
    action.setScriptFile(basePath + "/PropertyEditor.js");
    action.setDefaultShortcut(new QKeySequence("g,p"));
    action.setDefaultCommands(["gp"]);
    action.setGroupSortOrder(3700);
    action.setSortOrder(100);
    action.setWidgetNames(["ViewMenu", "WidgetsToolBar", "ViewToolsPanel", "WidgetsMatrixPanel"]);

    var pe = new PropertyEditorImpl(basePath);
    var dock = new RDockWidget(qsTr("Property Editor"), appWin);
    dock.objectName = "PropertyEditorDock";
    dock.setWidget(pe.widget);
    appWin.addPropertyListener(pe);
    if (RSettings.getQtVersion() >= 0x060000) {
        appWin.addLayerListener(pe);
    }
    else {
        appWin.addLayerListener(pe.getRLayerListener());
    }
    appWin.addDockWidget(Qt.RightDockWidgetArea, dock);
    PropertyEditor.instance = pe;

    dock.shown.connect(function() { action.setChecked(true); });
    dock.hidden.connect(function() { action.setChecked(false); });
};
