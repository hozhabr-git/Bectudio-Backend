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
exports.DemoRequestsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const throttler_1 = require("@nestjs/throttler");
const auth_decorators_1 = require("../../common/auth.decorators");
const demo_requests_dto_1 = require("./demo-requests.dto");
const demo_requests_service_1 = require("./demo-requests.service");
let DemoRequestsController = class DemoRequestsController {
    requests;
    constructor(requests) {
        this.requests = requests;
    }
    create(userId, email, dto) {
        return this.requests.create(userId, email, dto.message);
    }
};
exports.DemoRequestsController = DemoRequestsController;
__decorate([
    (0, common_1.Post)(),
    (0, throttler_1.Throttle)({ default: { limit: 3, ttl: 3600000 } }),
    __param(0, (0, auth_decorators_1.CurrentUser)('id')),
    __param(1, (0, auth_decorators_1.CurrentUser)('email')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, demo_requests_dto_1.CreateDemoRequestDto]),
    __metadata("design:returntype", void 0)
], DemoRequestsController.prototype, "create", null);
exports.DemoRequestsController = DemoRequestsController = __decorate([
    (0, swagger_1.ApiTags)('Demo requests'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('me/demo-requests'),
    __metadata("design:paramtypes", [demo_requests_service_1.DemoRequestsService])
], DemoRequestsController);
//# sourceMappingURL=demo-requests.controller.js.map