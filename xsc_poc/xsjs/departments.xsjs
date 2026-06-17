/**
 * departments.xsjs
 * XS Classic (NEO) server-side JavaScript for Department operations.
 *
 * Routes:
 *   GET    /departments.xsjs           -> list all departments
 *   GET    /departments.xsjs?id=D001   -> get single department
 *   POST   /departments.xsjs           -> create / update department
 */

"use strict";

var conn;

function setJsonResponse(status, body) {
    $.response.status      = status;
    $.response.contentType = "application/json";
    $.response.setBody(JSON.stringify(body));
}

function getConnection() {
    if (!conn) { conn = $.db.getConnection(); }
    return conn;
}

function closeConnection() {
    if (conn) { try { conn.close(); } catch (e) {} conn = null; }
}

function getSessionUser() {
    try { return $.session.getUsername(); } catch (e) { return "SYSTEM"; }
}

function handleGet() {
    var deptId = $.request.parameters.get("id") || "";
    var db     = getConnection();
    var sql, pstmt;

    if (deptId) {
        sql   = 'SELECT DEPARTMENT_ID, DEPARTMENT_NAME, MANAGER_ID, LOCATION, COST_CENTER, BUDGET, STATUS ' +
                'FROM "POC_SCHEMA"."poc.db.tables::DEPARTMENTS" WHERE DEPARTMENT_ID = ?';
        pstmt = db.prepareStatement(sql);
        pstmt.setString(1, deptId);
    } else {
        sql   = 'SELECT DEPARTMENT_ID, DEPARTMENT_NAME, MANAGER_ID, LOCATION, COST_CENTER, BUDGET, STATUS ' +
                'FROM "POC_SCHEMA"."poc.db.tables::DEPARTMENTS" WHERE STATUS = \'ACTIVE\' ORDER BY DEPARTMENT_NAME';
        pstmt = db.prepareStatement(sql);
    }

    pstmt.execute();
    var rs      = pstmt.getResultSet();
    var results = [];

    while (rs.next()) {
        results.push({
            DEPARTMENT_ID:   rs.getString(1),
            DEPARTMENT_NAME: rs.getString(2),
            MANAGER_ID:      rs.getString(3),
            LOCATION:        rs.getString(4),
            COST_CENTER:     rs.getString(5),
            BUDGET:          rs.getDecimal(6),
            STATUS:          rs.getString(7)
        });
    }

    rs.close();
    pstmt.close();

    if (deptId && results.length === 0) {
        setJsonResponse(404, { success: false, message: "Department not found: " + deptId });
        return;
    }

    setJsonResponse(200, { success: true, count: results.length, data: results });
}

function handlePost() {
    var body;
    try { body = JSON.parse($.request.body.asString()); }
    catch (e) { setJsonResponse(400, { success: false, message: "Invalid JSON body" }); return; }

    if (!body.DEPARTMENT_ID || !body.DEPARTMENT_NAME) {
        setJsonResponse(400, { success: false, message: "DEPARTMENT_ID and DEPARTMENT_NAME are required" });
        return;
    }

    var db = getConnection();
    var lv_exists = 0;

    var chkStmt = db.prepareStatement(
        'SELECT COUNT(1) FROM "POC_SCHEMA"."poc.db.tables::DEPARTMENTS" WHERE DEPARTMENT_ID = ?'
    );
    chkStmt.setString(1, body.DEPARTMENT_ID);
    chkStmt.execute();
    var chkRs = chkStmt.getResultSet();
    if (chkRs.next()) { lv_exists = chkRs.getInteger(1); }
    chkRs.close(); chkStmt.close();

    var pstmt, msg;

    if (lv_exists === 0) {
        pstmt = db.prepareStatement(
            'INSERT INTO "POC_SCHEMA"."poc.db.tables::DEPARTMENTS" ' +
            '(DEPARTMENT_ID, DEPARTMENT_NAME, MANAGER_ID, LOCATION, COST_CENTER, BUDGET, STATUS, CREATED_BY, CREATED_AT) ' +
            'VALUES (?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)'
        );
        pstmt.setString(1, body.DEPARTMENT_ID);
        pstmt.setString(2, body.DEPARTMENT_NAME);
        pstmt.setString(3, body.MANAGER_ID  || "");
        pstmt.setString(4, body.LOCATION    || "");
        pstmt.setString(5, body.COST_CENTER || "");
        pstmt.setDecimal(6, body.BUDGET     || 0);
        pstmt.setString(7, body.STATUS      || "ACTIVE");
        pstmt.setString(8, getSessionUser());
        msg = "Department " + body.DEPARTMENT_ID + " created successfully";
    } else {
        pstmt = db.prepareStatement(
            'UPDATE "POC_SCHEMA"."poc.db.tables::DEPARTMENTS" ' +
            'SET DEPARTMENT_NAME=?, MANAGER_ID=?, LOCATION=?, COST_CENTER=?, BUDGET=?, STATUS=?, MODIFIED_BY=?, MODIFIED_AT=CURRENT_TIMESTAMP ' +
            'WHERE DEPARTMENT_ID=?'
        );
        pstmt.setString(1, body.DEPARTMENT_NAME);
        pstmt.setString(2, body.MANAGER_ID  || "");
        pstmt.setString(3, body.LOCATION    || "");
        pstmt.setString(4, body.COST_CENTER || "");
        pstmt.setDecimal(5, body.BUDGET     || 0);
        pstmt.setString(6, body.STATUS      || "ACTIVE");
        pstmt.setString(7, getSessionUser());
        pstmt.setString(8, body.DEPARTMENT_ID);
        msg = "Department " + body.DEPARTMENT_ID + " updated successfully";
    }

    pstmt.execute();
    pstmt.close();
    db.commit();

    setJsonResponse(200, { success: true, message: msg });
}

try {
    switch ($.request.method) {
        case $.net.http.GET:  handleGet();  break;
        case $.net.http.POST: handlePost(); break;
        default: setJsonResponse(405, { success: false, message: "Method not allowed" });
    }
} catch (err) {
    setJsonResponse(500, { success: false, message: "Internal server error: " + err.message });
} finally {
    closeConnection();
}
