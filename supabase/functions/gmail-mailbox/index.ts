import { mailboxHandler } from '../_shared/gmail/runtime.ts';
Deno.serve(mailboxHandler);
