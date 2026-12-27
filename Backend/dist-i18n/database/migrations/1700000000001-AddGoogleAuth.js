"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AddGoogleAuth1700000000001 = void 0;
class AddGoogleAuth1700000000001 {
    async up(runner) {
        await runner.query(`ALTER TABLE users ADD COLUMN "googleId" varchar(64) UNIQUE`);
        await runner.query(`ALTER TABLE users ALTER COLUMN "passwordHash" DROP NOT NULL`);
    }
    async down(runner) {
        await runner.query(`ALTER TABLE users ALTER COLUMN "passwordHash" SET NOT NULL`);
        await runner.query(`ALTER TABLE users DROP COLUMN "googleId"`);
    }
}
exports.AddGoogleAuth1700000000001 = AddGoogleAuth1700000000001;
//# sourceMappingURL=1700000000001-AddGoogleAuth.js.map