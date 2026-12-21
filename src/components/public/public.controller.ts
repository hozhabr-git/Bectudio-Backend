import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth.decorators';
import { defaultLocale, supportedLocales } from '../../i18n/messages';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  @Public()
  @Get('locales')
  locales() {
    return {
      default: defaultLocale,
      locales: supportedLocales,
      rtl: ['fa', 'ar'],
    };
  }
}
