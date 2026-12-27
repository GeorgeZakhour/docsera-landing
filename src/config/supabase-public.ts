// The public (anon) Supabase credentials, in a module with no `import.meta.env`
// so Node can load it too: the browser reads them through scripts/reach.ts, the
// profile-page generator (scripts/entity-pages.ts) reads them here.
//
// Same anon credentials the patient app uses (lib/app/const.dart). Safe to embed
// client-side: RLS limits what anon reads.
export const DEFAULT_SUPABASE_URL = 'https://api.docsera.app';
export const SUPABASE_ANON_KEY =
	'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzc0Mzg4NDY0LCJleHAiOjE5MzIwNjg0NjR9.Q9lVxKdVMbZge7vOgn_Ffroc8iVrpNtkFxqUugfwkPs';
