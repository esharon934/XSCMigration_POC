/**
 * util.xsjs
 * Utility endpoints: health-check, current user info, DB connectivity.
 *
 * Routes:
 *   GET /util.xsjs?action=ping       -> basic alive check
 *   GET /util.xsjs?action=whoami     -> session user info
 *   GET /util.xsjs?action=dbcheck    -> HANA DB connectivity check
 */

"use strict";

function setJsonResponse(status, body) {
    $.response.status      = status;
    $.response.contentType = "application/json";
    $.response.setBody(JSON.stringify(body));
}

var action = ($.request.parameters.get("action") || "ping").toLowerCase();

try {
    if ($.request.method !== $.net.http.GET) {
        setJsonResponse(405, { success: false, message: "Only GET is supported on this endpoint" });
    } else if (action === "ping") {
        setJsonResponse(200, {
            success: true,
            message: "pong",
            timestamp: new Date().toISOString(),
            application: "POC HANA XSC Application"
        });
    } else if (action === "whoami") {
        setJsonResponse(200, {
            success:  true,
            username: $.session.getUsername(),
            language: $.session.language,
            client:   $.session.sapclient
        });
    } else if (action === "dbcheck") {
        var conn = $.db.getConnection();
        var pstmt = conn.prepareStatement("SELECT CURRENT_TIMESTAMP, SYSTEM_ID, DATABASE_NAME FROM M_DATABASE");
        pstmt.execute();
        var rs   = pstmt.getResultSet();
        var info = {};
        if (rs.next()) {
            info.current_timestamp = rs.getString(1);
            info.system_id         = rs.getString(2);
            info.database_name     = rs.getString(3);
        }
        rs.close(); pstmt.close(); conn.close();
        setJsonResponse(200, { success: true, db: info });
    } else {
        setJsonResponse(400, { success: false, message: "Unknown action: " + action });
    }
} catch (err) {
    setJsonResponse(500, { success: false, message: "Error: " + err.message });
}
