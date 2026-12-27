"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrandOwnerNote1700000000011 = void 0;
class BrandOwnerNote1700000000011 {
    async up(runner) {
        await runner.query(`ALTER TABLE brands ADD COLUMN owner_note text`);
        await runner.query(`ALTER TABLE brands ADD COLUMN owner_note_updated_at timestamptz`);
        await runner.query(`ALTER TABLE brands ADD COLUMN owner_note_updated_by uuid`);
    }
    async down(runner) {
        await runner.query(`ALTER TABLE brands DROP COLUMN owner_note_updated_by`);
        await runner.query(`ALTER TABLE brands DROP COLUMN owner_note_updated_at`);
        await runner.query(`ALTER TABLE brands DROP COLUMN owner_note`);
    }
}
exports.BrandOwnerNote1700000000011 = BrandOwnerNote1700000000011;
//# sourceMappingURL=1700000000011-BrandOwnerNote.js.map