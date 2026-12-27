"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CurrentUser = exports.BrandOwner = exports.SuperAdmin = exports.GlobalRoles = exports.Roles = exports.Public = exports.BRAND_OWNER_KEY = exports.SUPERADMIN_KEY = exports.GLOBAL_ROLE_KEY = exports.ROLE_KEY = exports.PUBLIC = void 0;
const common_1 = require("@nestjs/common");
exports.PUBLIC = 'auth:public';
exports.ROLE_KEY = 'auth:roles';
exports.GLOBAL_ROLE_KEY = 'auth:global-roles';
exports.SUPERADMIN_KEY = 'auth:superadmin';
exports.BRAND_OWNER_KEY = 'auth:brand-owner';
const Public = () => (0, common_1.SetMetadata)(exports.PUBLIC, true);
exports.Public = Public;
const Roles = (...roles) => (0, common_1.SetMetadata)(exports.ROLE_KEY, roles);
exports.Roles = Roles;
const GlobalRoles = (...roles) => (0, common_1.SetMetadata)(exports.GLOBAL_ROLE_KEY, roles);
exports.GlobalRoles = GlobalRoles;
const SuperAdmin = () => (0, common_1.SetMetadata)(exports.SUPERADMIN_KEY, true);
exports.SuperAdmin = SuperAdmin;
const BrandOwner = () => (0, common_1.SetMetadata)(exports.BRAND_OWNER_KEY, true);
exports.BrandOwner = BrandOwner;
exports.CurrentUser = (0, common_1.createParamDecorator)((field, context) => {
    const user = context.switchToHttp().getRequest().user;
    return field ? user?.[field] : user;
});
//# sourceMappingURL=auth.decorators.js.map