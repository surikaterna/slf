import { Event } from 'slf';
import slfDebug from 'slf-debug';
import createSlfSentryDriver, { CreateSlfSentryLoggerOptions } from './createSlfSentryDriver';

export default function createSlfSentryDebugDriver(sentryUrl: string, options?: CreateSlfSentryLoggerOptions): (event: Event) => void {
  const slfSentry = createSlfSentryDriver(sentryUrl, options);

  return (event) => {
    slfDebug(event);
    slfSentry(event);
  };
}
