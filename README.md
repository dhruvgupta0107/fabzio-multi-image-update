# Fabzio 3D – Multiple Product Photos Update

This update lets the admin upload up to **8 photos per product** (JPG, PNG, WEBP; maximum 5 MB each). The public product detail window displays a main image with clickable thumbnails. Product cards show a small photo-count label when a product has more than one photo.

## Before replacing website files

1. Open your Supabase project → SQL Editor.
2. Run `supabase/multi-image-migration.sql` once. It adds `image_urls` and `image_paths` and copies existing single-photo records into those arrays, so old products keep their current photos.
3. Replace `app.js`, `index.html`, and `styles.css` in your website repository with the files in this update.
4. **Keep your existing `config.js` unchanged.** It contains your working Supabase project URL, public anon/publishable key, and WhatsApp link. Do not upload a service-role/secret key to the website.
5. Commit/push the files and wait for your hosting deployment. Hard-refresh the website (`Ctrl+Shift+R`).

## Adding multiple photos

1. Sign in and open Manage products.
2. Select up to 8 images in the product photo picker. You can multi-select using Ctrl-click or Shift-click, or select multiple files in the file picker.
3. Save the product. The first image is used as the product-card cover; customers can open the product and select the other images from the thumbnail strip.
4. When editing an existing product, leaving the photo picker empty keeps its existing photos. Selecting new photos replaces the existing gallery.

The legacy `image_url` and `image_path` columns are still populated with the first photo for backward compatibility. All images are stored in the existing `product-images` Supabase Storage bucket.
