"use strict";
/*
 * ATTENTION: An "eval-source-map" devtool has been used.
 * This devtool is neither made for production nor for readable output files.
 * It uses "eval()" calls to create a separate source file with attached SourceMaps in the browser devtools.
 * If you are trying to read the output file, select a different devtool (https://webpack.js.org/configuration/devtool/)
 * or disable the default devtool with "devtool: false".
 * If you are looking for production-ready output files, see mode: "production" (https://webpack.js.org/configuration/mode/).
 */
(() => {
var exports = {};
exports.id = "instrumentation";
exports.ids = ["instrumentation"];
exports.modules = {

/***/ "(instrument)/./instrumentation.ts":
/*!****************************!*\
  !*** ./instrumentation.ts ***!
  \****************************/
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

eval("__webpack_require__.r(__webpack_exports__);\n/* harmony export */ __webpack_require__.d(__webpack_exports__, {\n/* harmony export */   onRequestError: () => (/* binding */ onRequestError),\n/* harmony export */   register: () => (/* binding */ register)\n/* harmony export */ });\n/* harmony import */ var _sentry_nextjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! @sentry/nextjs */ \"(instrument)/./node_modules/@sentry/nextjs/build/cjs/index.server.js\");\n/* harmony import */ var _sentry_nextjs__WEBPACK_IMPORTED_MODULE_0___default = /*#__PURE__*/__webpack_require__.n(_sentry_nextjs__WEBPACK_IMPORTED_MODULE_0__);\n\n// Server + edge error tracking. Inert unless SENTRY_DSN is set, so this stays a\n// complete no-op until a Sentry project exists and the env var is configured\n// in Vercel (optional SENTRY_TRACES_SAMPLE_RATE, default 0).\n// Server-only on purpose: it captures the route-handler / server-action /\n// server-component errors testers actually hit (500s) without adding the Sentry\n// SDK to the client bundle. Client-side capture can be added later via\n// instrumentation-client.ts if needed.\nasync function register() {\n    if (true) {\n        const { installPublicDnsDispatcher } = await Promise.all(/*! import() */[__webpack_require__.e(\"vendor-chunks/undici\"), __webpack_require__.e(\"_instrument_lib_net_public-dns_ts\")]).then(__webpack_require__.bind(__webpack_require__, /*! @/lib/net/public-dns */ \"(instrument)/./lib/net/public-dns.ts\"));\n        installPublicDnsDispatcher();\n    }\n    const dsn = process.env.SENTRY_DSN;\n    if (!dsn) {\n        return;\n    }\n    _sentry_nextjs__WEBPACK_IMPORTED_MODULE_0__.init({\n        dsn,\n        environment: \"development\",\n        tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0)\n    });\n}\n// Next.js calls this for uncaught errors in server components, route handlers,\n// and server actions. A no-op until register() initializes Sentry.\nconst onRequestError = _sentry_nextjs__WEBPACK_IMPORTED_MODULE_0__.captureRequestError;\n//# sourceURL=[module]\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiKGluc3RydW1lbnQpLy4vaW5zdHJ1bWVudGF0aW9uLnRzIiwibWFwcGluZ3MiOiI7Ozs7Ozs7QUFBeUM7QUFFekMsZ0ZBQWdGO0FBQ2hGLDZFQUE2RTtBQUM3RSw2REFBNkQ7QUFDN0QsMEVBQTBFO0FBQzFFLGdGQUFnRjtBQUNoRix1RUFBdUU7QUFDdkUsdUNBQXVDO0FBQ2hDLGVBQWVDO0lBQ3BCLElBQUlDLElBQXFDLEVBQUU7UUFDekMsTUFBTSxFQUFFRywwQkFBMEIsRUFBRSxHQUFHLE1BQU0sK1BBQThCO1FBQzNFQTtJQUNGO0lBRUEsTUFBTUMsTUFBTUosUUFBUUMsR0FBRyxDQUFDSSxVQUFVO0lBQ2xDLElBQUksQ0FBQ0QsS0FBSztRQUNSO0lBQ0Y7SUFFQU4sZ0RBQVcsQ0FBQztRQUNWTTtRQUNBRyxhQXRCSjtRQXVCSUMsa0JBQWtCQyxPQUFPVCxRQUFRQyxHQUFHLENBQUNTLHlCQUF5QixJQUFJO0lBQ3BFO0FBQ0Y7QUFFQSwrRUFBK0U7QUFDL0UsbUVBQW1FO0FBQzVELE1BQU1DLGlCQUFpQmIsK0RBQTBCLENBQUMiLCJzb3VyY2VzIjpbIi9ob21lL2thbm9vbi9Qcm9qZWN0cy9CZXh0dWRpby1Nb2R1bGFyLVN0cnVjdHVyZS9Gcm9udGVuZC9pbnN0cnVtZW50YXRpb24udHMiXSwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgU2VudHJ5IGZyb20gXCJAc2VudHJ5L25leHRqc1wiO1xuXG4vLyBTZXJ2ZXIgKyBlZGdlIGVycm9yIHRyYWNraW5nLiBJbmVydCB1bmxlc3MgU0VOVFJZX0RTTiBpcyBzZXQsIHNvIHRoaXMgc3RheXMgYVxuLy8gY29tcGxldGUgbm8tb3AgdW50aWwgYSBTZW50cnkgcHJvamVjdCBleGlzdHMgYW5kIHRoZSBlbnYgdmFyIGlzIGNvbmZpZ3VyZWRcbi8vIGluIFZlcmNlbCAob3B0aW9uYWwgU0VOVFJZX1RSQUNFU19TQU1QTEVfUkFURSwgZGVmYXVsdCAwKS5cbi8vIFNlcnZlci1vbmx5IG9uIHB1cnBvc2U6IGl0IGNhcHR1cmVzIHRoZSByb3V0ZS1oYW5kbGVyIC8gc2VydmVyLWFjdGlvbiAvXG4vLyBzZXJ2ZXItY29tcG9uZW50IGVycm9ycyB0ZXN0ZXJzIGFjdHVhbGx5IGhpdCAoNTAwcykgd2l0aG91dCBhZGRpbmcgdGhlIFNlbnRyeVxuLy8gU0RLIHRvIHRoZSBjbGllbnQgYnVuZGxlLiBDbGllbnQtc2lkZSBjYXB0dXJlIGNhbiBiZSBhZGRlZCBsYXRlciB2aWFcbi8vIGluc3RydW1lbnRhdGlvbi1jbGllbnQudHMgaWYgbmVlZGVkLlxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHJlZ2lzdGVyKCkge1xuICBpZiAocHJvY2Vzcy5lbnYuTkVYVF9SVU5USU1FID09PSBcIm5vZGVqc1wiKSB7XG4gICAgY29uc3QgeyBpbnN0YWxsUHVibGljRG5zRGlzcGF0Y2hlciB9ID0gYXdhaXQgaW1wb3J0KFwiQC9saWIvbmV0L3B1YmxpYy1kbnNcIik7XG4gICAgaW5zdGFsbFB1YmxpY0Ruc0Rpc3BhdGNoZXIoKTtcbiAgfVxuXG4gIGNvbnN0IGRzbiA9IHByb2Nlc3MuZW52LlNFTlRSWV9EU047XG4gIGlmICghZHNuKSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgU2VudHJ5LmluaXQoe1xuICAgIGRzbixcbiAgICBlbnZpcm9ubWVudDogcHJvY2Vzcy5lbnYuTk9ERV9FTlYsXG4gICAgdHJhY2VzU2FtcGxlUmF0ZTogTnVtYmVyKHByb2Nlc3MuZW52LlNFTlRSWV9UUkFDRVNfU0FNUExFX1JBVEUgPz8gMCksXG4gIH0pO1xufVxuXG4vLyBOZXh0LmpzIGNhbGxzIHRoaXMgZm9yIHVuY2F1Z2h0IGVycm9ycyBpbiBzZXJ2ZXIgY29tcG9uZW50cywgcm91dGUgaGFuZGxlcnMsXG4vLyBhbmQgc2VydmVyIGFjdGlvbnMuIEEgbm8tb3AgdW50aWwgcmVnaXN0ZXIoKSBpbml0aWFsaXplcyBTZW50cnkuXG5leHBvcnQgY29uc3Qgb25SZXF1ZXN0RXJyb3IgPSBTZW50cnkuY2FwdHVyZVJlcXVlc3RFcnJvcjtcbiJdLCJuYW1lcyI6WyJTZW50cnkiLCJyZWdpc3RlciIsInByb2Nlc3MiLCJlbnYiLCJORVhUX1JVTlRJTUUiLCJpbnN0YWxsUHVibGljRG5zRGlzcGF0Y2hlciIsImRzbiIsIlNFTlRSWV9EU04iLCJpbml0IiwiZW52aXJvbm1lbnQiLCJ0cmFjZXNTYW1wbGVSYXRlIiwiTnVtYmVyIiwiU0VOVFJZX1RSQUNFU19TQU1QTEVfUkFURSIsIm9uUmVxdWVzdEVycm9yIiwiY2FwdHVyZVJlcXVlc3RFcnJvciJdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlUm9vdCI6IiJ9\n//# sourceURL=webpack-internal:///(instrument)/./instrumentation.ts\n");

/***/ }),

/***/ "child_process":
/*!********************************!*\
  !*** external "child_process" ***!
  \********************************/
/***/ ((module) => {

module.exports = require("child_process");

/***/ }),

/***/ "diagnostics_channel":
/*!**************************************!*\
  !*** external "diagnostics_channel" ***!
  \**************************************/
/***/ ((module) => {

module.exports = require("diagnostics_channel");

/***/ }),

/***/ "events":
/*!*************************!*\
  !*** external "events" ***!
  \*************************/
/***/ ((module) => {

module.exports = require("events");

/***/ }),

/***/ "fs":
/*!*********************!*\
  !*** external "fs" ***!
  \*********************/
/***/ ((module) => {

module.exports = require("fs");

/***/ }),

/***/ "import-in-the-middle":
/*!***************************************!*\
  !*** external "import-in-the-middle" ***!
  \***************************************/
/***/ ((module) => {

module.exports = require("import-in-the-middle");

/***/ }),

/***/ "module":
/*!*************************!*\
  !*** external "module" ***!
  \*************************/
/***/ ((module) => {

module.exports = require("module");

/***/ }),

/***/ "node:assert":
/*!******************************!*\
  !*** external "node:assert" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:assert");

/***/ }),

/***/ "node:async_hooks":
/*!***********************************!*\
  !*** external "node:async_hooks" ***!
  \***********************************/
/***/ ((module) => {

module.exports = require("node:async_hooks");

/***/ }),

/***/ "node:buffer":
/*!******************************!*\
  !*** external "node:buffer" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:buffer");

/***/ }),

/***/ "node:child_process":
/*!*************************************!*\
  !*** external "node:child_process" ***!
  \*************************************/
/***/ ((module) => {

module.exports = require("node:child_process");

/***/ }),

/***/ "node:console":
/*!*******************************!*\
  !*** external "node:console" ***!
  \*******************************/
/***/ ((module) => {

module.exports = require("node:console");

/***/ }),

/***/ "node:crypto":
/*!******************************!*\
  !*** external "node:crypto" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:crypto");

/***/ }),

/***/ "node:diagnostics_channel":
/*!*******************************************!*\
  !*** external "node:diagnostics_channel" ***!
  \*******************************************/
/***/ ((module) => {

module.exports = require("node:diagnostics_channel");

/***/ }),

/***/ "node:dns":
/*!***************************!*\
  !*** external "node:dns" ***!
  \***************************/
/***/ ((module) => {

module.exports = require("node:dns");

/***/ }),

/***/ "node:events":
/*!******************************!*\
  !*** external "node:events" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:events");

/***/ }),

/***/ "node:fs":
/*!**************************!*\
  !*** external "node:fs" ***!
  \**************************/
/***/ ((module) => {

module.exports = require("node:fs");

/***/ }),

/***/ "node:fs/promises":
/*!***********************************!*\
  !*** external "node:fs/promises" ***!
  \***********************************/
/***/ ((module) => {

module.exports = require("node:fs/promises");

/***/ }),

/***/ "node:http":
/*!****************************!*\
  !*** external "node:http" ***!
  \****************************/
/***/ ((module) => {

module.exports = require("node:http");

/***/ }),

/***/ "node:http2":
/*!*****************************!*\
  !*** external "node:http2" ***!
  \*****************************/
/***/ ((module) => {

module.exports = require("node:http2");

/***/ }),

/***/ "node:https":
/*!*****************************!*\
  !*** external "node:https" ***!
  \*****************************/
/***/ ((module) => {

module.exports = require("node:https");

/***/ }),

/***/ "node:inspector":
/*!*********************************!*\
  !*** external "node:inspector" ***!
  \*********************************/
/***/ ((module) => {

module.exports = require("node:inspector");

/***/ }),

/***/ "node:net":
/*!***************************!*\
  !*** external "node:net" ***!
  \***************************/
/***/ ((module) => {

module.exports = require("node:net");

/***/ }),

/***/ "node:os":
/*!**************************!*\
  !*** external "node:os" ***!
  \**************************/
/***/ ((module) => {

module.exports = require("node:os");

/***/ }),

/***/ "node:path":
/*!****************************!*\
  !*** external "node:path" ***!
  \****************************/
/***/ ((module) => {

module.exports = require("node:path");

/***/ }),

/***/ "node:perf_hooks":
/*!**********************************!*\
  !*** external "node:perf_hooks" ***!
  \**********************************/
/***/ ((module) => {

module.exports = require("node:perf_hooks");

/***/ }),

/***/ "node:querystring":
/*!***********************************!*\
  !*** external "node:querystring" ***!
  \***********************************/
/***/ ((module) => {

module.exports = require("node:querystring");

/***/ }),

/***/ "node:readline":
/*!********************************!*\
  !*** external "node:readline" ***!
  \********************************/
/***/ ((module) => {

module.exports = require("node:readline");

/***/ }),

/***/ "node:sqlite":
/*!******************************!*\
  !*** external "node:sqlite" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:sqlite");

/***/ }),

/***/ "node:stream":
/*!******************************!*\
  !*** external "node:stream" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:stream");

/***/ }),

/***/ "node:timers":
/*!******************************!*\
  !*** external "node:timers" ***!
  \******************************/
/***/ ((module) => {

module.exports = require("node:timers");

/***/ }),

/***/ "node:tls":
/*!***************************!*\
  !*** external "node:tls" ***!
  \***************************/
/***/ ((module) => {

module.exports = require("node:tls");

/***/ }),

/***/ "node:url":
/*!***************************!*\
  !*** external "node:url" ***!
  \***************************/
/***/ ((module) => {

module.exports = require("node:url");

/***/ }),

/***/ "node:util":
/*!****************************!*\
  !*** external "node:util" ***!
  \****************************/
/***/ ((module) => {

module.exports = require("node:util");

/***/ }),

/***/ "node:util/types":
/*!**********************************!*\
  !*** external "node:util/types" ***!
  \**********************************/
/***/ ((module) => {

module.exports = require("node:util/types");

/***/ }),

/***/ "node:worker_threads":
/*!**************************************!*\
  !*** external "node:worker_threads" ***!
  \**************************************/
/***/ ((module) => {

module.exports = require("node:worker_threads");

/***/ }),

/***/ "node:zlib":
/*!****************************!*\
  !*** external "node:zlib" ***!
  \****************************/
/***/ ((module) => {

module.exports = require("node:zlib");

/***/ }),

/***/ "path":
/*!***********************!*\
  !*** external "path" ***!
  \***********************/
/***/ ((module) => {

module.exports = require("path");

/***/ }),

/***/ "perf_hooks":
/*!*****************************!*\
  !*** external "perf_hooks" ***!
  \*****************************/
/***/ ((module) => {

module.exports = require("perf_hooks");

/***/ }),

/***/ "require-in-the-middle":
/*!****************************************!*\
  !*** external "require-in-the-middle" ***!
  \****************************************/
/***/ ((module) => {

module.exports = require("require-in-the-middle");

/***/ }),

/***/ "url":
/*!**********************!*\
  !*** external "url" ***!
  \**********************/
/***/ ((module) => {

module.exports = require("url");

/***/ }),

/***/ "util":
/*!***********************!*\
  !*** external "util" ***!
  \***********************/
/***/ ((module) => {

module.exports = require("util");

/***/ }),

/***/ "worker_threads":
/*!*********************************!*\
  !*** external "worker_threads" ***!
  \*********************************/
/***/ ((module) => {

module.exports = require("worker_threads");

/***/ })

};
;

// load runtime
var __webpack_require__ = require("./webpack-runtime.js");
__webpack_require__.C(exports);
var __webpack_exec__ = (moduleId) => (__webpack_require__(__webpack_require__.s = moduleId))
var __webpack_exports__ = __webpack_require__.X(0, ["vendor-chunks/next","vendor-chunks/@opentelemetry","vendor-chunks/@swc","vendor-chunks/@sentry","vendor-chunks/stacktrace-parser"], () => (__webpack_exec__("(instrument)/./instrumentation.ts")));
module.exports = __webpack_exports__;

})();