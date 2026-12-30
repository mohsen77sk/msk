import { provideTranslocoScope } from '@jsverse/transloco';
import { scopeLoader } from '@msk/shared/utils/transloco';
export function provideMessagesTranslations() {
  return provideTranslocoScope({
    scope: 'messages',
    loader: scopeLoader((lang: string, root: string) => import(`./${root}/${lang}.json`)),
  });
}
