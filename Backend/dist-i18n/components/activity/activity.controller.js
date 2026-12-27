"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminActivityController = exports.ActivityController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/auth.decorators");
const activity_dto_1 = require("./activity.dto");
const activity_service_1 = require("./activity.service");
let ActivityController = class ActivityController {
    activity;
    constructor(activity) {
        this.activity = activity;
    }
    record(userId, email, dto) {
        return this.activity.recordForUser(userId, email, dto);
    }
};
exports.ActivityController = ActivityController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, auth_decorators_1.CurrentUser)('email')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, activity_dto_1.RecordActivityDto]),
    __metadata("design:returntype", void 0)
], ActivityController.prototype, "record", null);
exports.ActivityController = ActivityController = __decorate([
    (0, swagger_1.ApiTags)('Activity'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('activity'),
    __metadata("design:paramtypes", [activity_service_1.ActivityService])
], ActivityController);
let AdminActivityController = class AdminActivityController {
    activity;
    constructor(activity) {
        this.activity = activity;
    }
    list(query) {
        return this.activity.list(query);
    }
};
exports.AdminActivityController = AdminActivityController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [activity_dto_1.ActivityListQueryDto]),
    __metadata("design:returntype", void 0)
], AdminActivityController.prototype, "list", null);
exports.AdminActivityController = AdminActivityController = __decorate([
    (0, swagger_1.ApiTags)('Activity'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, auth_decorators_1.SuperAdmin)(),
    (0, common_1.Controller)('admin/activity'),
    __metadata("design:paramtypes", [activity_service_1.ActivityService])
], AdminActivityController);
//# sourceMappingURL=activity.controller.js.map