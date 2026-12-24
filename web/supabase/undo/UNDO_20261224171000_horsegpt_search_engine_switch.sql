-- Undo: take the search engine switch away. With no row, the site tells search engines to stay out.
delete from horsegpt.feature_flags where key = 'seo_indexing_enabled';
