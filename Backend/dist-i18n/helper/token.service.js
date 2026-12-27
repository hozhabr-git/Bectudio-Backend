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
Object.defineProperty(exports, "__esModule", { value: true });
exports.TokenService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const config_1 = require("@nestjs/config");
const node_crypto_1 = require("node:crypto");
const class_validator_1 = require("class-validator");
let TokenService = class TokenService {
    jwt;
    config;
    constructor(jwt, config) {
        this.jwt = jwt;
        this.config = config;
    }
    get ttl() {
        return this.config.getOrThrow('JWT_TTL_SECONDS');
    }
    get options() {
        return {
            secret: this.config.getOrThrow('JWT_SECRET'),
            issuer: this.config.getOrThrow('JWT_ISSUER'),
            audience: this.config.getOrThrow('JWT_AUDIENCE'),
        };
    }
    sign(sub, version) {
        return this.jwt.signAsync({ sub, version }, { ...this.options, algorithm: 'HS256', expiresIn: this.ttl, jwtid: (0, node_crypto_1.randomUUID)() });
    }
    async verify(token) {
        const claims = await this.jwt.verifyAsync(token, {
            ...this.options,
            algorithms: ['HS256'],
        });
        if (typeof claims.sub !== 'string' || !(0, class_validator_1.isUUID)(claims.sub) || !Number.isInteger(claims.version))
            throw new Error('Invalid claims');
        return claims;
    }
};
exports.TokenService = TokenService;
exports.TokenService = TokenService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        config_1.ConfigService])
], TokenService);
//# sourceMappingURL=token.service.js.map