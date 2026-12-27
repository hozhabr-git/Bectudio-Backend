"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRAND_MEMBER_ROLE = exports.BRAND_OWNER_ROLE = void 0;
exports.isSuperAdminEmail = isSuperAdminEmail;
exports.isBrandOwnerRole = isBrandOwnerRole;
exports.BRAND_OWNER_ROLE = 'brand_owner';
exports.BRAND_MEMBER_ROLE = 'brand_member';
function isSuperAdminEmail(email, configured) {
    const expected = configured?.trim().toLowerCase() ?? '';
    return expected.length > 0 && email.trim().toLowerCase() === expected;
}
function isBrandOwnerRole(role) {
    return role === exports.BRAND_OWNER_ROLE || role === 'OWNER';
}
//# sourceMappingURL=access.js.map