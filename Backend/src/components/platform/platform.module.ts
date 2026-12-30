import { Module } from '@nestjs/common';
import { PlatformDatabaseService } from './database.service';
import { PlatformController } from './platform.controller';
import { InternalServiceGuard } from './internal.guard';
import { PlatformProviderService } from './provider.service';
import { PlatformStorageService } from './storage.service';
import { PlatformAccountsService } from './accounts.service';
import { MediaController } from './media.controller';
@Module({controllers:[PlatformController,MediaController],providers:[PlatformDatabaseService,PlatformProviderService,PlatformStorageService,PlatformAccountsService,InternalServiceGuard],exports:[PlatformDatabaseService,PlatformProviderService,PlatformStorageService]})
export class PlatformModule {}
