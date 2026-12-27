"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const brand_entity_1 = require("../../database/brand.entity");
const catalog_entity_1 = require("../../database/catalog.entity");
const refresh_token_entity_1 = require("../../database/refresh-token.entity");
const team_entity_1 = require("../../database/team.entity");
const user_entity_1 = require("../../database/user.entity");
const activity_module_1 = require("../activity/activity.module");
const brand_access_guard_1 = require("../brands/brand-access.guard");
const mail_module_1 = require("../mail/mail.module");
const auth_module_1 = require("../auth/auth.module");
const team_controller_1 = require("./team.controller");
const team_service_1 = require("./team.service");
let TeamModule = class TeamModule {
};
exports.TeamModule = TeamModule;
exports.TeamModule = TeamModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                user_entity_1.UserEntity,
                brand_entity_1.BrandEntity,
                brand_entity_1.BrandMembershipEntity,
                team_entity_1.BrandMemberAgentEntity,
                team_entity_1.TeamInviteEntity,
                catalog_entity_1.AgentEntity,
                refresh_token_entity_1.RefreshTokenEntity,
            ]),
            activity_module_1.ActivityModule,
            mail_module_1.MailModule,
            auth_module_1.AuthModule,
        ],
        controllers: [team_controller_1.BrandTeamController, team_controller_1.TeamJoinController],
        providers: [team_service_1.TeamService, brand_access_guard_1.BrandAccessGuard],
    })
], TeamModule);
//# sourceMappingURL=team.module.js.map