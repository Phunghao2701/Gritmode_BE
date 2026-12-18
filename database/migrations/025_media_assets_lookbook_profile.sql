ALTER TABLE media_assets
  DROP CONSTRAINT IF EXISTS media_assets_asset_type_check,
  DROP CONSTRAINT IF EXISTS media_assets_crop_profile_check;

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_asset_type_check
    CHECK (asset_type IN ('product', 'collection', 'banner', 'lookbook')),
  ADD CONSTRAINT media_assets_crop_profile_check
    CHECK (crop_profile IN ('product', 'collection', 'banner', 'lookbook'));
