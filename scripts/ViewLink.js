/**
 * Copyright (c) 2011-2026 by Andrew Mustun. All rights reserved.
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
 * \class ViewLink
 * \brief Links from messages in the command line history to locations in
 * the drawing and highlighting of such locations in the graphics views.
 *
 * A tool which reports a position, entities or an area to the user embeds a
 * link into its message. Hovering the link in the command line history
 * highlights the target in the graphics views of the drawing, clicking the
 * link also brings the target into view (centered) and keeps it highlighted
 * until the drawing is modified, Escape is pressed, the user clicks into the
 * drawing in idle mode (a right-click only removes the highlighting) or
 * another link is used.
 *
 * Typical use in a tool:
 *
 * \code
 * EAction.handleUserWarning(
 *     ViewLink.message(qsTr("Loop not closed at point %1."), ViewLink.position(pos)),
 *     false);
 * \endcode
 *
 * - ViewLink.position(pos), ViewLink.entity(entityIds), ViewLink.area(box)
 *   return the HTML of a link (with a default or the given link text).
 * - ViewLink.message(text, ...) escapes the (translated) text and replaces
 *   %1, %2, ... with the given links. Note that the message is HTML: pass
 *   false for the parameter 'escape' of EAction.handleUserWarning,
 *   handleUserMessage or handleUserInfo.
 * - ViewLink.highlightPosition, ViewLink.highlightEntities,
 *   ViewLink.highlightArea highlight a target immediately (e.g. when the
 *   message is shown), ViewLink.clear removes the highlighting.
 *
 * Links are fragment links of the format
 * "#position:x,y@token", "#entity:id,id,...@token" or "#area:x1,y1,x2,y2@token".
 * The token identifies the drawing the link refers to. The command line
 * (scripts/Widgets/CommandLine) forwards hovered and clicked links to
 * ViewLink.linkHovered and ViewLink.linkClicked.
 *
 * The highlighting is shown as overlay of the graphics views in fixed pixel
 * size (independent of the zoom factor): a red halo in RHI based views and
 * a red outline in image based views.
 */
function ViewLink() {
}

/**
 * ID of the graphics view overlay used for highlighting.
 */
ViewLink.overlayId = 7001;

/**
 * Name of the property of graphics views which identifies their drawing.
 */
ViewLink.tokenProperty = "ViewLinkToken";

/**
 * Radius of the marker of a highlighted position in pixels.
 */
ViewLink.markerRadius = 10;

/**
 * \return The object which holds the overlays of the given view: the view
 * itself for image based views, the RHI view widget for RHI based views or
 * undefined if the view does not support overlays.
 */
ViewLink.getOverlayView = function(view) {
    if (isNull(view)) {
        return undefined;
    }

    if (isFunction(view.addToOverlay)) {
        return view;
    }

    if (typeof(RGraphicsViewRhi3D)!=="undefined") {
        var rhiView = RGraphicsViewRhi3D.getViewOf(view);
        if (!isNull(rhiView) && isFunction(rhiView.addToOverlay)) {
            return rhiView;
        }
    }

    return undefined;
};

/**
 * \return Array of [view, overlayView, isRhi] for all graphics views of the
 * given document interface which support overlays.
 */
ViewLink.getOverlayViews = function(di) {
    var ret = [];
    if (isNull(di)) {
        return ret;
    }

    var scenes = di.getGraphicsScenes();
    for (var i=0; i<scenes.length; i++) {
        var views = scenes[i].getGraphicsViews();
        for (var k=0; k<views.length; k++) {
            var overlayView = ViewLink.getOverlayView(views[k]);
            if (isNull(overlayView)) {
                continue;
            }
            ret.push([views[k], overlayView, !isFunction(views[k].addToOverlay)]);
        }
    }
    return ret;
};

ViewLink.getDefaultDocumentInterface = function() {
    var appWin = EAction.getMainWindow();
    if (isNull(appWin)) {
        return undefined;
    }
    return appWin.getDocumentInterface();
};

/**
 * \return Token which identifies the drawing of the given document
 * interface in links. The token is attached to the graphics views of the
 * drawing.
 */
ViewLink.getToken = function(di) {
    var views = ViewLink.getOverlayViews(di);
    var token = undefined;
    var i, t;
    for (i=0; i<views.length; i++) {
        t = views[i][1].property(ViewLink.tokenProperty);
        if (isString(t) && t.length>0) {
            token = t;
            break;
        }
    }

    if (isNull(token)) {
        if (views.length===0) {
            return "";
        }
        token = Date.now().toString(36) + Math.floor(Math.random()*1.0e9).toString(36);
    }

    // tag all views (views might have been added since):
    for (i=0; i<views.length; i++) {
        t = views[i][1].property(ViewLink.tokenProperty);
        if (t!==token) {
            views[i][1].setProperty(ViewLink.tokenProperty, token);
        }
    }

    return token;
};

/**
 * \return [document interface, MDI child] of the drawing with the given
 * token or undefined if that drawing is no longer open. For an empty token,
 * the current drawing is returned.
 */
ViewLink.findDocument = function(token) {
    var appWin = EAction.getMainWindow();
    if (isNull(appWin)) {
        return undefined;
    }

    if (isNull(token) || token.length===0) {
        var di = appWin.getDocumentInterface();
        if (isNull(di)) {
            return undefined;
        }
        return [di, appWin.getMdiChild()];
    }

    var mdiArea = appWin.getMdiArea();
    if (isNull(mdiArea)) {
        return undefined;
    }
    var mdiChildren = mdiArea.subWindowList();
    for (var i=0; i<mdiChildren.length; i++) {
        var mdiChild = mdiChildren[i];
        if (!isFunction(mdiChild.getDocumentInterface)) {
            continue;
        }
        var cdi = mdiChild.getDocumentInterface();
        var views = ViewLink.getOverlayViews(cdi);
        for (var k=0; k<views.length; k++) {
            if (views[k][1].property(ViewLink.tokenProperty)===token) {
                return [cdi, mdiChild];
            }
        }
    }

    return undefined;
};

ViewLink.createLink = function(type, data, text, di) {
    if (isNull(di)) {
        di = ViewLink.getDefaultDocumentInterface();
    }
    var token = ViewLink.getToken(di);
    var href = "#" + type + ":" + data;
    if (token.length>0) {
        href += "@" + token;
    }
    return "<a href='" + href + "'>" + RS.escape(text) + "</a>";
};

/**
 * \return HTML link to the given position (RVector).
 *
 * \param text Link text (plain text). Default: coordinate as "x/y".
 * \param di Document interface. Default: current document interface.
 */
ViewLink.position = function(pos, text, di) {
    if (!isValidVector(pos)) {
        return RS.escape(isNull(text) ? "?/?" : text);
    }
    if (isNull(text)) {
        text = ViewLink.numberToString(pos.x) + "/" + ViewLink.numberToString(pos.y);
    }
    return ViewLink.createLink("position", pos.x + "," + pos.y, text, di);
};

/**
 * \return HTML link to the given entity or entities.
 *
 * \param entityIds Entity ID or array of entity IDs.
 * \param text Link text (plain text). Default: list of the entity IDs.
 * \param di Document interface. Default: current document interface.
 */
ViewLink.entity = function(entityIds, text, di) {
    if (!isArray(entityIds)) {
        entityIds = [entityIds];
    }
    if (isNull(text)) {
        text = entityIds.join(", ");
    }
    return ViewLink.createLink("entity", entityIds.join(","), text, di);
};

/**
 * \return HTML link to the given rectangular area (RBox).
 *
 * \param text Link text (plain text). Default: corners as "x1/y1 - x2/y2".
 * \param di Document interface. Default: current document interface.
 */
ViewLink.area = function(box, text, di) {
    var c1 = box.getMinimum();
    var c2 = box.getMaximum();
    if (isNull(text)) {
        text = ViewLink.numberToString(c1.x) + "/" + ViewLink.numberToString(c1.y) + " - " +
               ViewLink.numberToString(c2.x) + "/" + ViewLink.numberToString(c2.y);
    }
    return ViewLink.createLink("area", [c1.x, c1.y, c2.x, c2.y].join(","), text, di);
};

/**
 * \return HTML message: the given plain text (escaped) with the place
 * holders %1, %2, ... replaced by the remaining arguments (HTML, typically
 * links created with ViewLink.position, ViewLink.entity or ViewLink.area).
 */
ViewLink.message = function(text) {
    var ret = RS.escape(text);
    // workaround for Qt showing &quot; in label:
    ret = ret.replace(/&quot;/g, "\"");
    var args = arguments;
    return ret.replace(/%(\d+)/g, function(match, n) {
        var idx = parseInt(n, 10);
        if (idx>=1 && idx<args.length) {
            return "" + args[idx];
        }
        return match;
    });
};

/**
 * \return The given HTML message without links (link texts only), e.g. for
 * dialogs.
 */
ViewLink.stripLinks = function(html) {
    return html.replace(/<a\s[^>]*>/gi, "").replace(/<\/a>/gi, "");
};

/**
 * \return Number formatted for link texts (up to 6 decimals, no trailing zeros).
 */
ViewLink.numberToString = function(num) {
    var ret = sprintf("%.6f", num);
    if (ret.indexOf(".")!==-1) {
        ret = ret.replace(/0+$/, "").replace(/\.$/, "");
    }
    if (ret==="-0") {
        ret = "0";
    }
    var decimalPoint = RSettings.getStringValue("Input/DecimalPoint", ".");
    if (decimalPoint!==".") {
        ret = ret.replace(".", decimalPoint);
    }
    return ret;
};

/**
 * Parses the given link fragment (or href or QUrl).
 *
 * \return Object with the properties type ("position", "entity" or "area"),
 * token and position (RVector), entityIds (array) or box (RBox) or undefined
 * if the given link is not a view link.
 */
ViewLink.parse = function(link) {
    if (isNull(link)) {
        return undefined;
    }
    if (!isString(link)) {
        // QUrl:
        if (isFunction(link.fragment)) {
            link = link.fragment();
        }
        else {
            link = link.toString();
        }
    }

    var m = /^#?(position|entity|area):([^@]*)(?:@(.*))?$/.exec(link);
    if (isNull(m)) {
        return undefined;
    }

    var ret = {
        type: m[1],
        token: isNull(m[3]) ? "" : m[3]
    };

    var i;
    var values = m[2].split(",");
    if (ret.type==="entity") {
        ret.entityIds = [];
        for (i=0; i<values.length; i++) {
            var id = parseInt(values[i], 10);
            if (isNumber(id)) {
                ret.entityIds.push(id);
            }
        }
        if (ret.entityIds.length===0) {
            return undefined;
        }
        return ret;
    }

    for (i=0; i<values.length; i++) {
        values[i] = parseFloat(values[i]);
        if (!isNumber(values[i])) {
            return undefined;
        }
    }

    if (ret.type==="position") {
        if (values.length<2) {
            return undefined;
        }
        ret.position = new RVector(values[0], values[1]);
    }
    else {
        if (values.length<4) {
            return undefined;
        }
        ret.box = new RBox(new RVector(values[0], values[1]), new RVector(values[2], values[3]));
    }

    return ret;
};

ViewLink.getColor = function() {
    return RSettings.getColorValue("GraphicsViewColors/ViewLinkHighlightColor", new RColor(255,0,0));
};

ViewLink.toQColor = function(color, alpha) {
    return new QColor(color.red(), color.green(), color.blue(), isNull(alpha) ? 255 : Math.round(alpha));
};

ViewLink.createPath = function(color, penWidth, fillAlpha) {
    var path = new RPainterPath();
    if (penWidth>0) {
        var pen = new QPen(ViewLink.toQColor(color));
        pen.setStyle(Qt.SolidLine);
        pen.setWidthF(penWidth);
        path.setPen(pen);
    }
    else {
        path.setPen(new QPen(Qt.NoPen));
    }
    if (isNull(fillAlpha)) {
        path.setBrush(new QBrush(Qt.NoBrush));
    }
    else {
        path.setBrush(new QBrush(ViewLink.toQColor(color, fillAlpha)));
    }
    path.setFixedPenColor(true);
    path.setFixedBrushColor(true);
    path.setPixelWidth(true);
    return path;
};

/**
 * \return Overlay drawable for the given painter path. The drawable is an
 * on screen marker: pixel units and pixel widths refer to pixels on screen,
 * also in the print preview, and the drawable is never printed.
 */
ViewLink.createDrawable = function(path) {
    var drawable = RGraphicsSceneDrawable.createFromPainterPath(path);
    drawable.setMode(RGraphicsSceneDrawable.ScreenPixelUnit, true);
    return drawable;
};

/**
 * \return Factor to convert pixels into the unit of pixel unit overlays of
 * the given view.
 */
ViewLink.getPixelFactor = function(viewInfo) {
    if (viewInfo[2]) {
        // RHI view: device independent pixels
        return 1.0;
    }
    return RSettings.getHighResolutionGraphicsView() ? RSettings.getDevicePixelRatio() : 1.0;
};

/**
 * \return Drawables for the marker of a highlighted position: a red halo
 * (glowing ring) for RHI views, a red circle for image based views.
 */
ViewLink.getPositionDrawables = function(viewInfo, pos) {
    var ret = [];
    var color = ViewLink.getColor();
    var f = ViewLink.getPixelFactor(viewInfo);
    var r = ViewLink.markerRadius * f;
    var path, drawable;

    if (!viewInfo[2]) {
        // image based view: circle
        path = ViewLink.createPath(color, 2*f);
        path.addEllipse(-r, -r, 2*r, 2*r);
        drawable = ViewLink.createDrawable(path);
        drawable.setPixelUnit(true);
        drawable.setOffset(pos);
        ret.push(drawable);
        return ret;
    }

    // RHI view: halo, built from translucent rings around the circle,
    // with the opacity falling off with the distance from the circle:
    var sigma = 2.6;
    var step = 1.0;
    var maxDist = 8.0;
    for (var d=0.0; d<maxDist; d+=step) {
        var dm = d + step/2;
        var alpha = 255 * 0.85 * Math.exp(-(dm*dm) / (2*sigma*sigma));
        if (alpha<2) {
            break;
        }

        // ring outside and ring inside of the circle:
        var rings = [[r+d, r+d+step], [r-d-step, r-d]];
        for (var i=0; i<rings.length; i++) {
            var ri = rings[i][0];
            var ro = rings[i][1];
            if (ri<0) {
                ri = 0;
            }
            if (ro<=ri) {
                continue;
            }
            path = ViewLink.createPath(color, 0, alpha);
            path.setFillRule(Qt.OddEvenFill);
            path.addEllipse(-ro, -ro, 2*ro, 2*ro);
            if (ri>0) {
                path.addEllipse(-ri, -ri, 2*ri, 2*ri);
            }
            drawable = ViewLink.createDrawable(path);
            drawable.setPixelUnit(true);
            drawable.setOffset(pos);
            ret.push(drawable);
        }
    }

    return ret;
};

/**
 * \return Drawables for a highlighted area: red outline with translucent fill.
 */
ViewLink.getAreaDrawables = function(viewInfo, box) {
    var color = ViewLink.getColor();
    var f = ViewLink.getPixelFactor(viewInfo);
    var c1 = box.getMinimum();
    var c2 = box.getMaximum();

    var path = ViewLink.createPath(color, 2*f, 32);
    path.moveTo(new RVector(c1.x, c1.y));
    path.lineTo(new RVector(c2.x, c1.y));
    path.lineTo(new RVector(c2.x, c2.y));
    path.lineTo(new RVector(c1.x, c2.y));
    path.lineTo(new RVector(c1.x, c1.y));

    return [ ViewLink.createDrawable(path) ];
};

/**
 * \return Drawables for highlighted entities: red outline along the
 * entities (or around the bounding box of entities without simple geometry).
 */
ViewLink.getEntityDrawables = function(viewInfo, doc, entityIds) {
    var ret = [];
    var color = ViewLink.getColor();
    var f = ViewLink.getPixelFactor(viewInfo);

    for (var i=0; i<entityIds.length; i++) {
        var entity = doc.queryEntityDirect(entityIds[i]);
        if (isNull(entity) || entity.isUndone()) {
            continue;
        }
        if (entity.getBlockId()!==doc.getCurrentBlockId()) {
            continue;
        }

        var shapes = [];
        if (!isBlockReferenceEntity(entity) && isFunction(entity.getShapes)) {
            shapes = ViewLink.explodeShapes(entity.getShapes());
        }

        if (shapes.length===0) {
            var box = entity.getBoundingBox();
            if (box.isValid()) {
                ret = ret.concat(ViewLink.getAreaDrawables(viewInfo, box));
            }
            continue;
        }

        var path = ViewLink.createPath(color, 4*f);
        for (var k=0; k<shapes.length; k++) {
            ViewLink.addShapeToPath(path, shapes[k]);
        }
        ret.push(ViewLink.createDrawable(path));
    }

    return ret;
};

/**
 * Adds the given shape to the given painter path. Curves are added as
 * smooth sequences of short line segments.
 */
ViewLink.addShapeToPath = function(path, shape) {
    var i;

    if (isCircleShape(shape)) {
        shape = new RArc(shape.getCenter(), shape.getRadius(), 0.0, 2*Math.PI, false);
    }

    if (isArcShape(shape)) {
        var sweep = Math.abs(shape.getSweep());
        var n = Math.max(4, Math.ceil(128 * sweep / (2*Math.PI)));
        var a1 = shape.getStartAngle();
        var da = (shape.isReversed() ? -sweep : sweep) / n;
        var c = shape.getCenter();
        var r = shape.getRadius();
        for (i=0; i<=n; i++) {
            var a = a1 + i*da;
            var p = new RVector(c.x + Math.cos(a)*r, c.y + Math.sin(a)*r);
            if (i===0) {
                path.moveTo(p);
            }
            else {
                path.lineTo(p);
            }
        }
        return;
    }

    var pl = undefined;
    if (isEllipseShape(shape) && isFunction(shape.approximateWithArcs)) {
        pl = shape.approximateWithArcs(64);
    }
    else if (isSplineShape(shape) && isFunction(shape.toPolyline)) {
        pl = shape.toPolyline(64);
    }
    if (!isNull(pl) && isFunction(pl.getExploded)) {
        var segments = pl.getExploded();
        if (segments.length>0) {
            for (i=0; i<segments.length; i++) {
                ViewLink.addShapeToPath(path, segments[i]);
            }
            return;
        }
    }

    if (isFunction(shape.getStartPoint)) {
        var sp = shape.getStartPoint();
        if (isValidVector(sp)) {
            path.moveTo(sp);
        }
    }
    path.addShape(shape);
};

ViewLink.explodeShapes = function(shapes) {
    var ret = [];
    for (var i=0; i<shapes.length; i++) {
        var shape = shapes[i];
        if (isPolylineShape(shape)) {
            ret = ret.concat(shape.getExploded());
        }
        else {
            ret.push(shape);
        }
    }
    return ret;
};

/**
 * \return Bounding box of the given target (see ViewLink.parse) or undefined.
 */
ViewLink.getTargetBox = function(di, target) {
    if (target.type==="position") {
        return new RBox(target.position, target.position);
    }
    if (target.type==="area") {
        return target.box;
    }

    var doc = di.getDocument();
    var ret = undefined;
    for (var i=0; i<target.entityIds.length; i++) {
        var entity = doc.queryEntityDirect(target.entityIds[i]);
        if (isNull(entity) || entity.isUndone()) {
            continue;
        }
        var box = entity.getBoundingBox();
        if (!box.isValid()) {
            continue;
        }
        if (isNull(ret)) {
            ret = box;
        }
        else {
            ret.growToInclude(box);
        }
    }
    return ret;
};

ViewLink.updateView = function(viewInfo) {
    if (viewInfo[2]) {
        // RHI views update their overlays automatically
        return;
    }
    viewInfo[0].regenerate(false);
};

/**
 * Highlights the given target (see ViewLink.parse) in all graphics views
 * of the given document interface, replacing any previous highlighting.
 */
ViewLink.highlight = function(target, di) {
    if (isNull(target)) {
        return;
    }
    if (isNull(di)) {
        di = ViewLink.getDefaultDocumentInterface();
    }
    if (isNull(di)) {
        return;
    }

    var doc = di.getDocument();
    var views = ViewLink.getOverlayViews(di);
    ViewLink.installListener(di, views);
    for (var i=0; i<views.length; i++) {
        var viewInfo = views[i];
        var drawables;
        if (target.type==="position") {
            drawables = ViewLink.getPositionDrawables(viewInfo, target.position);
        }
        else if (target.type==="area") {
            drawables = ViewLink.getAreaDrawables(viewInfo, target.box);
        }
        else {
            drawables = ViewLink.getEntityDrawables(viewInfo, doc, target.entityIds);
        }

        viewInfo[1].clearOverlay(ViewLink.overlayId);
        for (var k=0; k<drawables.length; k++) {
            viewInfo[1].addToOverlay(ViewLink.overlayId, k, drawables[k]);
        }
        viewInfo[1].setProperty("ViewLinkHighlight", true);
        ViewLink.updateView(viewInfo);
    }
};

/**
 * Installs a transaction listener for the given document interface (once
 * per drawing) which removes the highlighting when the drawing is modified.
 */
ViewLink.installListener = function(di, views) {
    if (views.length===0) {
        return;
    }
    for (var i=0; i<views.length; i++) {
        if (views[i][1].property("ViewLinkListener")===true) {
            return;
        }
    }
    views[0][1].setProperty("ViewLinkListener", true);

    // listener of the document interface (notified immediately, before
    // the tool that applied the operation can highlight something new):
    var listener = new RTransactionListenerAdapter();
    di.addTransactionListener(listener);
    listener.transactionUpdated.connect(function(document, transaction) {
        if (isNull(document) || isNull(transaction)) {
            return;
        }
        ViewLink.clear(di);
    });
};

/**
 * Highlights the given position (RVector) in the graphics views.
 */
ViewLink.highlightPosition = function(pos, di) {
    if (!isValidVector(pos)) {
        return;
    }
    ViewLink.highlight({ type: "position", position: pos }, di);
};

/**
 * Highlights the entities with the given ID(s) in the graphics views.
 */
ViewLink.highlightEntities = function(entityIds, di) {
    if (!isArray(entityIds)) {
        entityIds = [entityIds];
    }
    ViewLink.highlight({ type: "entity", entityIds: entityIds }, di);
};

/**
 * Highlights the given area (RBox) in the graphics views.
 */
ViewLink.highlightArea = function(box, di) {
    ViewLink.highlight({ type: "area", box: box }, di);
};

/**
 * Removes the highlighting from the graphics views of the given document
 * interface.
 *
 * \return True if there was highlighting to remove.
 */
ViewLink.clear = function(di) {
    if (isNull(di)) {
        di = ViewLink.getDefaultDocumentInterface();
    }
    if (isNull(di)) {
        return false;
    }

    var ret = false;
    var views = ViewLink.getOverlayViews(di);
    for (var i=0; i<views.length; i++) {
        var viewInfo = views[i];
        if (viewInfo[1].property("ViewLinkHighlight")!==true) {
            continue;
        }
        viewInfo[1].clearOverlay(ViewLink.overlayId);
        viewInfo[1].setProperty("ViewLinkHighlight", false);
        ViewLink.updateView(viewInfo);
        ret = true;
    }
    return ret;
};

/**
 * Brings the given target (see ViewLink.parse) into view: centers the
 * target in the current view of the given document interface. Zooms out if
 * the target does not fit into the view.
 */
ViewLink.center = function(target, di) {
    if (isNull(target)) {
        return;
    }
    if (isNull(di)) {
        di = ViewLink.getDefaultDocumentInterface();
    }
    if (isNull(di)) {
        return;
    }

    var view = di.getLastKnownViewWithFocus();
    if (isNull(view)) {
        return;
    }

    var box = ViewLink.getTargetBox(di, target);
    if (isNull(box) || !box.isValid()) {
        return;
    }

    var viewBox = view.getBox();
    if (box.getWidth()>viewBox.getWidth()*0.9 || box.getHeight()>viewBox.getHeight()*0.9) {
        view.zoomTo(box, 50);
    }
    else {
        view.centerToPoint(box.getCenter());
    }
};

/**
 * Called by the command line when the mouse cursor enters a link in the
 * history: highlights the target.
 *
 * \return Token of the drawing in which the target was highlighted (see
 * ViewLink.linkLeft) or undefined if nothing was highlighted.
 */
ViewLink.linkHovered = function(link) {
    var target = ViewLink.parse(link);
    if (isNull(target)) {
        return undefined;
    }
    var found = ViewLink.findDocument(target.token);
    if (isNull(found)) {
        return undefined;
    }
    ViewLink.highlight(target, found[0]);
    return target.token;
};

/**
 * Called by the command line when the mouse cursor leaves a link in the
 * history: removes the highlighting from the drawing with the given token
 * (if that drawing is still open).
 */
ViewLink.linkLeft = function(token) {
    var found = ViewLink.findDocument(token);
    if (isNull(found)) {
        return;
    }
    ViewLink.clear(found[0]);
};

/**
 * Called by the command line when a link in the history is clicked:
 * activates the drawing of the link, highlights the target and centers it.
 *
 * \return True if the given link is a view link.
 */
ViewLink.linkClicked = function(link) {
    var target = ViewLink.parse(link);
    if (isNull(target)) {
        return false;
    }
    var found = ViewLink.findDocument(target.token);
    if (isNull(found)) {
        return true;
    }

    var appWin = EAction.getMainWindow();
    if (!isNull(found[1]) && !isNull(appWin)) {
        var mdiArea = appWin.getMdiArea();
        if (!isNull(mdiArea) && mdiArea.activeSubWindow()!==found[1]) {
            mdiArea.setActiveSubWindow(found[1]);
        }
    }

    ViewLink.center(target, found[0]);
    ViewLink.highlight(target, found[0]);
    return true;
};
