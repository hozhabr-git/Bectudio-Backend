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
exports.TeamJoinController = exports.BrandTeamController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const auth_decorators_1 = require("../../common/auth.decorators");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const team_dto_1 = require("./team.dto");
const team_service_1 = require("./team.service");
let BrandTeamController = class BrandTeamController {
    team;
    constructor(team) {
        this.team = team;
    }
    mine(user, brandId) {
        return this.team.mine(user.id, brandId, user.superAdmin);
    }
    list(brandId) {
        return this.team.list(brandId);
    }
    create(user, brandId, dto) {
        return this.team.createMember(user.id, brandId, dto, user.superAdmin);
    }
    invite(user, brandId, dto) {
        return this.team.invite(user.id, brandId, dto, user.superAdmin);
    }
    update(user, brandId, userId, dto) {
        return this.team.updateMember(user.id, brandId, userId, dto);
    }
    remove(user, brandId, userId) {
        return this.team.removeMember(user.id, brandId, userId);
    }
    removeInvite(user, brandId, inviteId) {
        return this.team.removeInvite(user.id, brandId, inviteId);
    }
};
exports.BrandTeamController = BrandTeamController;
__decorate([
    (0, common_1.Get)('my-agents'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "mine", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Get)('team'),
    __param(0, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "list", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Post)('team'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, team_dto_1.CreateTeamMemberDto]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "create", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Post)('team/invites'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, team_dto_1.InviteTeamMemberDto]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "invite", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Patch)('team/:userId'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('userId', common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, team_dto_1.UpdateTeamMemberDto]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "update", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Delete)('team/:userId'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('userId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "remove", null);
__decorate([
    (0, auth_decorators_1.BrandOwner)(),
    (0, common_1.Delete)('team/invites/:inviteId'),
    __param(0, (0, auth_decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('brandId', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('inviteId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], BrandTeamController.prototype, "removeInvite", null);
exports.BrandTeamController = BrandTeamController = __decorate([
    (0, swagger_1.ApiTags)('Team'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(brand_access_guard_1.BrandAccessGuard),
    (0, common_1.Controller)('brands/:brandId'),
    __metadata("design:paramtypes", [team_service_1.TeamService])
], BrandTeamController);
let TeamJoinController = class TeamJoinController {
    team;
    constructor(team) {
        this.team = team;
    }
    preview(dto) {
        return this.team.preview(dto.token);
    }
    join(dto) {
        return this.team.accept(dto);
    }
};
exports.TeamJoinController = TeamJoinController;
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('invites/preview'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [team_dto_1.PreviewInviteDto]),
    __metadata("design:returntype", void 0)
], TeamJoinController.prototype, "preview", null);
__decorate([
    (0, auth_decorators_1.Public)(),
    (0, common_1.Post)('join'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [team_dto_1.AcceptInviteDto]),
    __metadata("design:returntype", void 0)
], TeamJoinController.prototype, "join", null);
exports.TeamJoinController = TeamJoinController = __decorate([
    (0, swagger_1.ApiTags)('Team'),
    (0, common_1.Controller)('team'),
    __metadata("design:paramtypes", [team_service_1.TeamService])
], TeamJoinController);
//# sourceMappingURL=team.controller.js.map