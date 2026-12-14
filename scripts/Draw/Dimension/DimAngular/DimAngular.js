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

include("scripts/Draw/Dimension/Dimension.js");

/**
 * \class DimAngular
 * \brief Draw angular dimension.
 * The first entity is a line or arc. If the first entity is a line,
 * a second entity has to be chosen which is also a line.
 * If using max angle, this action creates a 3 point angular dimension.
 * If the two lines are collinear (angle of 180 degrees), there is no
 * intersection point and the user is asked for the center of the
 * dimension arc instead. In this case, a 3 point angular dimension is
 * created.
 * \ingroup ecma_draw_dimension
 */
function DimAngular(guiAction) {
    Dimension.call(this, guiAction);

    // for common dimension data (set by options toolbar in Dimension class)
    this.data = new RDimensionData();

    //this.data2L = new RDimAngular2LData();
    //this.data3P = new RDimAngular3PData();
    this.dimArcPosition = RVector.invalid;
    this.firstEntity = undefined;
    this.firstShape = undefined;
    this.secondEntity = undefined;
    this.secondShape = undefined;
    // center of dimension arc, only used if the two lines are collinear:
    this.center = RVector.invalid;
    this.useMaxAngle = false;
    this.setUiOptions(["../Dimension.ui", "DimAngular.ui"]);
}

DimAngular.prototype = new Dimension();

DimAngular.State = {
    SettingFirstEntity : 0,
    SettingSecondEntity : 1,
    SettingDimPos : 2,
    SettingCenter : 3
};

DimAngular.prototype.beginEvent = function() {
    Dimension.prototype.beginEvent.call(this);

    this.setState(DimAngular.State.SettingFirstEntity);
};

DimAngular.prototype.setState = function(state) {
    Dimension.prototype.setState.call(this, state);

    this.setCrosshairCursor();

    var appWin = RMainWindowQt.getMainWindow();
    switch (this.state) {
    case DimAngular.State.SettingFirstEntity:
        this.getDocumentInterface().setClickMode(RAction.PickEntity);
//        this.data2L.setExtensionLine1Start(RVector.invalid);
//        this.data2L.setExtensionLine1End(RVector.invalid);
//        this.data2L.setExtensionLine2Start(RVector.invalid);
//        this.data2L.setExtensionLine2End(RVector.invalid);
//        this.data2L.setDimArcPosition(RVector.invalid);
        this.firstEntity = undefined;
        this.firstShape = undefined;
        this.secondEntity = undefined;
        this.secondShape = undefined;
        this.center = RVector.invalid;
        this.dimArcPosition = RVector.invalid;
        var trFirstEntity = qsTr("Arc or first of two lines");
        this.setLeftMouseTip(trFirstEntity);
        this.setCommandPrompt(trFirstEntity);
        this.setRightMouseTip(EAction.trCancel);
        break;

    case DimAngular.State.SettingSecondEntity:
        this.getDocumentInterface().setClickMode(RAction.PickEntity);
//        this.data2L.setExtensionLine2Start(RVector.invalid);
//        this.data2L.setExtensionLine2End(RVector.invalid);
//        this.data2L.setDimArcPosition(RVector.invalid);
        this.secondEntity = undefined;
        this.secondShape = undefined;
        this.center = RVector.invalid;
        this.dimArcPosition = RVector.invalid;
        var trSecondEntity = qsTr("Second line");
        this.setLeftMouseTip(trSecondEntity);
        this.setCommandPrompt(trSecondEntity);
        this.setRightMouseTip(EAction.trBack);
        break;

    case DimAngular.State.SettingCenter:
        // collinear lines: no intersection point, ask for center:
        this.getDocumentInterface().setClickMode(RAction.PickCoordinate);
        this.center = RVector.invalid;
        this.dimArcPosition = RVector.invalid;
        var trCenter = qsTr("Center of dimension arc");
        this.setCommandPrompt(trCenter);
        this.setLeftMouseTip(trCenter);
        this.setRightMouseTip(EAction.trBack);
        break;

    case DimAngular.State.SettingDimPos:
        this.getDocumentInterface().setClickMode(RAction.PickCoordinate);
        this.dimArcPosition = RVector.invalid;
        //this.data2L.setDefinitionPoint(RVector.invalid);
        var trDimPos = qsTr("Dimension arc location");
        this.setCommandPrompt(trDimPos);
        this.setLeftMouseTip(trDimPos);
        this.setRightMouseTip(EAction.trBack);
        break;
    }

    EAction.showSnapTools();
};

DimAngular.prototype.escapeEvent = function() {
    switch (this.state) {
    case DimAngular.State.SettingFirstEntity:
        EAction.prototype.escapeEvent.call(this);
        break;

    case DimAngular.State.SettingSecondEntity:
        this.setState(DimAngular.State.SettingFirstEntity);
        break;

    case DimAngular.State.SettingCenter:
        this.setState(DimAngular.State.SettingSecondEntity);
        break;

    case DimAngular.State.SettingDimPos:
        if (isArcShape(this.firstShape)) {
            this.setState(DimAngular.State.SettingFirstEntity);
        }
        else if (this.isCollinear()) {
            this.setState(DimAngular.State.SettingCenter);
        }
        else {
            this.setState(DimAngular.State.SettingSecondEntity);
        }
        break;
    }
};

DimAngular.prototype.initUiOptions = function(resume, optionsToolBar, forDialog) {
    Dimension.prototype.initUiOptions.call(this, resume, optionsToolBar, forDialog);

    var widgetNames = [ "ScaleAction", "ScaleLabelAction", "ScaleSeparatorAction", "AutoScaleAction" ];
    for (var i=0; i<widgetNames.length; i++) {
        var w = optionsToolBar.findChild(widgetNames[i]);
        if (!isNull(w)) {
            w.visible = false;
        }
    }
};

DimAngular.prototype.pickEntity = function(event, preview) {
    var shape, appWin;
    
    var di = this.getDocumentInterface();
    var doc = this.getDocument();
    var entityId = this.getEntityId(event, preview);
    var entity = doc.queryEntity(entityId);
    var pos = event.getModelPosition();

    if (isNull(entity)) {
        return;
    }

    switch (this.state) {
    case DimAngular.State.SettingFirstEntity:
        shape = entity.getClosestSimpleShape(pos);

        if (isLineBasedShape(shape)) {
            this.firstEntity = entity;
            this.firstShape = shape;
            if (preview) {
                this.updatePreview();
            }
            else {
                this.setState(DimAngular.State.SettingSecondEntity);
            }
        }
        else if (isArcShape(shape)) {
            this.firstEntity = entity;
            this.firstShape = shape;
            if (preview) {
                this.updatePreview();
            }
            else {
                this.setState(DimAngular.State.SettingDimPos);
            }
        } else {
            if (!preview) {
                EAction.warnNotLineOrArc();
                break;
            }
        }
        break;

    case DimAngular.State.SettingSecondEntity:
        shape = entity.getClosestSimpleShape(pos);

        if (isLineBasedShape(shape)) {
            this.secondEntity = entity;
            this.secondShape = shape;
            if (preview) {
                this.updatePreview();
            }
            else {
                if (this.isCollinear()) {
                    // lines are collinear (180 degrees),
                    // there is no intersection point, ask for center:
                    this.setState(DimAngular.State.SettingCenter);
                }
                else {
                    this.setState(DimAngular.State.SettingDimPos);
                }
            }
        }
        else {
            if (!preview) {
                EAction.warnNotLine();
                break;
            }
        }
        break;
    }
};

DimAngular.prototype.pickCoordinate = function(event, preview) {
    var di = this.getDocumentInterface();

    switch (this.state) {
    case DimAngular.State.SettingCenter:
        var c = this.getCenterOnLine(event.getModelPosition());
        if (!isValidVector(c)) {
            break;
        }
        if (preview) {
            this.updatePreview();
        }
        else {
            this.center = c;
            di.setRelativeZero(c);
            this.setState(DimAngular.State.SettingDimPos);
        }
        break;

    case DimAngular.State.SettingDimPos:
        this.dimArcPosition = event.getModelPosition();
        if (preview) {
            this.updatePreview();
        }
        else {
            var op = this.getOperation(false);
            if (!isNull(op)) {
                di.applyOperation(op);
                this.setState(DimAngular.State.SettingFirstEntity);
            }
        }
        break;

    }
};

/**
 * \return RLine shape for the given line based shape (line, xline, ray).
 */
DimAngular.getLineShape = function(shape) {
    if (isXLineShape(shape) || isRayShape(shape)) {
        return shape.getLineShape();
    }
    return shape;
};

/**
 * \return True if the two chosen shapes are lines which are collinear.
 * Such lines have no intersection point but can be dimensioned (180 degrees)
 * if the user provides the center of the dimension arc.
 */
DimAngular.prototype.isCollinear = function() {
    if (!isLineBasedShape(this.firstShape) || !isLineBasedShape(this.secondShape)) {
        return false;
    }

    var l1 = DimAngular.getLineShape(this.firstShape);
    var l2 = DimAngular.getLineShape(this.secondShape);

    if (l1.getLength()<RS.PointTolerance || l2.getLength()<RS.PointTolerance) {
        return false;
    }

    if (!l1.isParallel(l2)) {
        return false;
    }

    return l1.getDistanceTo(l2.getStartPoint(), false) < RS.PointTolerance &&
           l1.getDistanceTo(l2.getEndPoint(), false) < RS.PointTolerance;
};

/**
 * \return The given position projected onto the (infinite) line on which
 * the two collinear lines are located. The center of the dimension arc is
 * always on that line, so the dimensioned angle is exactly 180 degrees.
 */
DimAngular.prototype.getCenterOnLine = function(pos) {
    if (!isLineBasedShape(this.firstShape) || !isValidVector(pos)) {
        return RVector.invalid;
    }
    var l1 = DimAngular.getLineShape(this.firstShape);
    return l1.getClosestPointOnShape(pos, false);
};

/**
 * \return Array with the two extension line end points for collinear lines
 * and the given center. The points are on opposite sides of the center.
 */
DimAngular.prototype.getCollinearExtensionPoints = function(center) {
    var l1 = DimAngular.getLineShape(this.firstShape);
    var dir = RVector.createPolar(1.0, l1.getAngle());

    // signed distance from center along the common line:
    var getT = function(p) {
        return RVector.getDotProduct(p.operator_subtract(center), dir);
    };

    var c1 = [this.firstShape.getStartPoint(), this.firstShape.getEndPoint()];
    var c2 = [this.secondShape.getStartPoint(), this.secondShape.getEndPoint()];

    // find end points of first and second line on opposite sides of the
    // center, preferring the end points farthest away from the center:
    var best = undefined;
    var bestDist = -1.0;
    var i, k;
    for (i=0; i<c1.length; i++) {
        var t1 = getT(c1[i]);
        for (k=0; k<c2.length; k++) {
            var t2 = getT(c2[k]);
            if (t1*t2<0.0 && Math.abs(t1)>RS.PointTolerance && Math.abs(t2)>RS.PointTolerance) {
                if (Math.abs(t1)+Math.abs(t2)>bestDist) {
                    bestDist = Math.abs(t1)+Math.abs(t2);
                    best = [c1[i], c2[k]];
                }
            }
        }
    }

    if (!isNull(best)) {
        return best;
    }

    // both lines are on the same side of the center:
    // use the end point farthest from the center and the same point,
    // mirrored at the center:
    var all = c1.concat(c2);
    var p = undefined;
    for (i=0; i<all.length; i++) {
        if (isNull(p) || center.getDistanceTo(all[i])>center.getDistanceTo(p)) {
            p = all[i];
        }
    }
    if (center.getDistanceTo(p)<RS.PointTolerance) {
        return undefined;
    }
    return [p, center.operator_multiply(2.0).operator_subtract(p)];
};

DimAngular.prototype.getEntity = function(preview) {
    if (!isLineBasedShape(this.firstShape) && !isArcShape(this.firstShape)) {
        return undefined;
    }

    if (isLineBasedShape(this.firstShape) && !isLineBasedShape(this.secondShape)) {
        return undefined;
    }

    var di = this.getDocumentInterface();

    // 3 point angular dimension (center, two points):
    var use3P = this.useMaxAngle;

    if (isLineBasedShape(this.firstShape) && this.isCollinear()) {
        // collinear lines (180 degrees): no intersection point,
        // center of dimension arc is chosen by the user:
        if (!isValidVector(this.center)) {
            return undefined;
        }

        var points = this.getCollinearExtensionPoints(this.center);
        if (isNull(points)) {
            return undefined;
        }

        // lines without intersection cannot be represented as
        // angular dimension from two lines:
        use3P = true;
        this.data3P = new RDimAngular3PData(this.data, RVector.invalid, RVector.invalid, RVector.invalid);
        this.data3P.setDimArcPosition(this.dimArcPosition);
        this.data3P.setCenter(this.center);
        this.data3P.setExtensionLine1End(points[0]);
        this.data3P.setExtensionLine2End(points[1]);

        if (!preview) {
            di.setRelativeZero(this.center);
        }
    }
    else if (isLineBasedShape(this.firstShape)) {
        var intersections = this.firstShape.getIntersectionPoints(getPtr(this.secondShape), false);

        if (intersections.length!==1) {
            return undefined;
        }

        var center = intersections[0];

        if (this.useMaxAngle) {
            this.data3P = new RDimAngular3PData(this.data, RVector.invalid, RVector.invalid, RVector.invalid);
            this.data3P.setDimArcPosition(this.dimArcPosition);
            this.data3P.setCenter(center);
//            this.data3P.setText(this.data.getText());
//            this.data3P.setUpperTolerance();
//            this.data3P.setDimArcPosition(this.data2L.getDimArcPosition());
            if (center.getDistanceTo(this.firstShape.getStartPoint()) <
                center.getDistanceTo(this.firstShape.getEndPoint())) {
                this.data3P.setExtensionLine1End(this.firstShape.getEndPoint());
            }
            else {
                this.data3P.setExtensionLine1End(this.firstShape.getStartPoint());
            }
            if (center.getDistanceTo(this.secondShape.getStartPoint()) <
                center.getDistanceTo(this.secondShape.getEndPoint())) {
                this.data3P.setExtensionLine2End(this.secondShape.getEndPoint());
            }
            else {
                this.data3P.setExtensionLine2End(this.secondShape.getStartPoint());
            }
        }

        else {
            this.data2L = new RDimAngular2LData(this.data, RVector.invalid, RVector.invalid, RVector.invalid, RVector.invalid);
            this.data2L.setDimArcPosition(this.dimArcPosition);
            if (center.getDistanceTo(this.firstShape.getStartPoint()) <
                center.getDistanceTo(this.firstShape.getEndPoint())) {
                this.data2L.setExtensionLine1Start(this.firstShape.getEndPoint());
                this.data2L.setExtensionLine1End(this.firstShape.getStartPoint());
            } else {
                this.data2L.setExtensionLine1Start(this.firstShape.getStartPoint());
                this.data2L.setExtensionLine1End(this.firstShape.getEndPoint());
            }

            if (center.getDistanceTo(this.secondShape.getStartPoint()) <
                center.getDistanceTo(this.secondShape.getEndPoint())) {
                this.data2L.setExtensionLine2Start(this.secondShape.getStartPoint());
                this.data2L.setExtensionLine2End(this.secondShape.getEndPoint());
            } else {
                this.data2L.setExtensionLine2Start(this.secondShape.getEndPoint());
                this.data2L.setExtensionLine2End(this.secondShape.getStartPoint());
            }
            if (!preview) {
                di.setRelativeZero(center);
            }
        }

        if (!preview) {
            di.setRelativeZero(center);
        }
    }

    if (isArcShape(this.firstShape)) {
        if (this.useMaxAngle) {
            this.data3P = new RDimAngular3PData(this.data, RVector.invalid, RVector.invalid, RVector.invalid);
            this.data3P.setDimArcPosition(this.dimArcPosition);
            this.data3P.setCenter(this.firstShape.getCenter());
            this.data3P.setExtensionLine1End(this.firstShape.getStartPoint());
            this.data3P.setExtensionLine2End(this.firstShape.getEndPoint());
        }
        else {
            this.data2L = new RDimAngular2LData(this.data, RVector.invalid, RVector.invalid, RVector.invalid, RVector.invalid);
            this.data2L.setDimArcPosition(this.dimArcPosition);
            this.data2L.setExtensionLine1Start(this.firstShape.getCenter());
            this.data2L.setExtensionLine1End(this.firstShape.getStartPoint());
            this.data2L.setExtensionLine2Start(this.firstShape.getCenter());
            this.data2L.setExtensionLine2End(this.firstShape.getEndPoint());
        }
    }

    var doc = this.getDocument();
    var entity;
    if (use3P) {
        if (isNull(this.data3P) || !this.data3P.isValid()) {
            return undefined;
        }
        entity = new RDimAngular3PEntity(doc, this.data3P);
    }
    else {
        if (isNull(this.data2L) || !this.data2L.isValid()) {
            return undefined;
        }
        entity = new RDimAngular2LEntity(doc, this.data2L);
    }

    if (!isEntity(entity)) {
        return undefined;
    }

    this.initEntity(entity, preview);

    return entity;
};

/**
 * Can be overwritten to initialize the added entity.
 */
DimAngular.prototype.initEntity = function(entity, preview) {
};

DimAngular.prototype.getOperation = function(preview) {
    var entity = this.getEntity(preview);
    if (isNull(entity)) {
        return undefined;
    }
    return new RAddObjectOperation(entity, this.getToolTitle());
};

DimAngular.prototype.getHighlightedEntities = function() {
    var ret = [];
    if (isEntity(this.firstEntity)) {
        ret.push(this.firstEntity.getId());
    }
    if (isEntity(this.secondEntity)) {
        ret.push(this.secondEntity.getId());
    }
    return ret;
};

DimAngular.prototype.slotUseMaxAngleChanged = function(v) {
    this.useMaxAngle = v;
    this.updatePreview(true);
};
