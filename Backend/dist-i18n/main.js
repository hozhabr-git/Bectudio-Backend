"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const core_1 = require("@nestjs/core");
const config_1 = require("@nestjs/config");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("./app.module");
const setup_1 = require("./setup");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, { bodyParser: false });
    (0, setup_1.setup)(app);
    const config = app.get(config_1.ConfigService);
    if (config.get('NODE_ENV') !== 'production')
        swagger_1.SwaggerModule.setup('docs', app, swagger_1.SwaggerModule.createDocument(app, new swagger_1.DocumentBuilder().setTitle('Nexus API').setVersion('1.0').addBearerAuth().build()));
    await app.listen(config.getOrThrow('PORT'), '0.0.0.0');
}
void bootstrap();
//# sourceMappingURL=main.js.map