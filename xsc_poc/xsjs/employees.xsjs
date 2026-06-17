/**
 * employees.xsjs
 * XS Classic (NEO) server-side JavaScript for Employee CRUD operations.
 * Exposes RESTful endpoints consumed by the UI layer.
 *
 * Routes (based on $.request.method + $.request.parameters):
 *   GET    /employees.xsjs                -> list all employees
 *   GET    /employees.xsjs?id=EMP001      -> get single employee
 *   POST   /employees.xsjs                -> create / update employee (upsert)
 *   DELETE /employees.xsjs?id=EMP001      -> soft-delete employee
 */

"use strict";

var conn;

/* ---------- helpers ---------- */

function setJsonResponse(status, body) {
    $.response.status      = status;
    $.response.contentType = "application/json";
    $.response.setBody(JSON.stringify(body));
}

function getConnection() {
    if (!conn) {
        conn = $.db.getConnection();
    }
    return conn;
}

function closeConnection() {
    if (conn) {
        try { conn.close(); } catch (e) { /* ignore */ }
        conn = null;
    }
}

function getSessionUser() {
    try { return $.session.getUsername(); } catch (e) { return "SYSTEM"; }
}

/* ---------- GET ---------- */

function handleGet() {
    var empId = $.request.parameters.get("id") || "";
    var db    = getConnection();

    var pstmt = db.prepareCall(
        'CALL "POC_SCHEMA"."poc.db.procedures::SP_GET_EMPLOYEE"(?,?,?,?)'
    );
    pstmt.setString(1, empId);
    pstmt.execute();

    var retCode = pstmt.getInteger(3);
    var message = pstmt.getString(4);

    if (retCode !== 0) {
        setJsonResponse(400, { success: false, message: message });
        pstmt.close();
        return;
    }

    var rs      = pstmt.getResultSet();
    var results = [];

    while (rs.next()) {
        results.push({
            EMPLOYEE_ID:     rs.getString(1),
            FIRST_NAME:      rs.getString(2),
            LAST_NAME:       rs.getString(3),
            FULL_NAME:       rs.getString(4),
            EMAIL:           rs.getString(5),
            DEPARTMENT_ID:   rs.getString(6),
            DEPARTMENT_NAME: rs.getString(7),
            JOB_TITLE:       rs.getString(8),
            SALARY:          rs.getDecimal(9),
            HIRE_DATE:       rs.getString(10),
            STATUS:          rs.getString(11),
            TENURE_DAYS:     rs.getInteger(12)
        });
    }

    rs.close();
    pstmt.close();

    if (empId && results.length === 0) {
        setJsonResponse(404, { success: false, message: "Employee not found: " + empId });
        return;
    }

    setJsonResponse(200, { success: true, count: results.length, data: results });
}

/* ---------- POST (upsert) ---------- */

function handlePost() {
    var body;
    try {
        body = JSON.parse($.request.body.asString());
    } catch (e) {
        setJsonResponse(400, { success: false, message: "Invalid JSON body" });
        return;
    }

    if (!body.EMPLOYEE_ID) {
        setJsonResponse(400, { success: false, message: "EMPLOYEE_ID is required" });
        return;
    }

    var db    = getConnection();
    var pstmt = db.prepareCall(
        'CALL "POC_SCHEMA"."poc.db.procedures::SP_UPSERT_EMPLOYEE"(?,?,?,?,?,?,?,?,?,?,?,?)'
    );

    pstmt.setString(1,  body.EMPLOYEE_ID   || "");
    pstmt.setString(2,  body.FIRST_NAME    || "");
    pstmt.setString(3,  body.LAST_NAME     || "");
    pstmt.setString(4,  body.EMAIL         || "");
    pstmt.setString(5,  body.DEPARTMENT_ID || "");
    pstmt.setString(6,  body.JOB_TITLE     || "");
    pstmt.setDecimal(7, body.SALARY        || 0);
    pstmt.setString(8,  body.HIRE_DATE     || "");
    pstmt.setString(9,  body.STATUS        || "ACTIVE");
    pstmt.setString(10, getSessionUser());
    pstmt.execute();

    var retCode = pstmt.getInteger(11);
    var message = pstmt.getString(12);
    pstmt.close();

    if (retCode !== 0) {
        setJsonResponse(400, { success: false, message: message });
        return;
    }

    db.commit();
    setJsonResponse(200, { success: true, message: message });
}

/* ---------- DELETE ---------- */

function handleDelete() {
    var empId = $.request.parameters.get("id") || "";

    if (!empId) {
        setJsonResponse(400, { success: false, message: "id parameter is required for DELETE" });
        return;
    }

    var db    = getConnection();
    var pstmt = db.prepareCall(
        'CALL "POC_SCHEMA"."poc.db.procedures::SP_DELETE_EMPLOYEE"(?,?,?,?)'
    );
    pstmt.setString(1, empId);
    pstmt.setString(2, getSessionUser());
    pstmt.execute();

    var retCode = pstmt.getInteger(3);
    var message = pstmt.getString(4);
    pstmt.close();

    if (retCode !== 0) {
        setJsonResponse(400, { success: false, message: message });
        return;
    }

    db.commit();
    setJsonResponse(200, { success: true, message: message });
}

/* ---------- router ---------- */

try {
    switch ($.request.method) {
        case $.net.http.GET:    handleGet();    break;
        case $.net.http.POST:   handlePost();   break;
        case $.net.http.DELETE: handleDelete(); break;
        default:
            setJsonResponse(405, { success: false, message: "Method not allowed" });
    }
} catch (err) {
    setJsonResponse(500, { success: false, message: "Internal server error: " + err.message });
} finally {
    closeConnection();
}
