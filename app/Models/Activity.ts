/**
 * The framework's Activity, published so the migration generator builds its table
 * for every dialect (Postgres has no schema dump to bring it in). Re-exported
 * unchanged, so fields the framework adds keep arriving.
 */
export { default } from '@stacksjs/defaults/app/Models/Activity'
