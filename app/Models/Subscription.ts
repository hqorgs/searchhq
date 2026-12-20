/**
 * The framework's Subscription, published so the migration generator builds its
 * table for every dialect. Account deletion (DELETE /api/me) refuses to load
 * without it, since it checks for a live subscription before erasing anyone.
 * Re-exported unchanged, so fields the framework adds keep arriving.
 */
export { default } from '@stacksjs/defaults/app/Models/Subscription'
