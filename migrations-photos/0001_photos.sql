-- JPEGs, already shrunk by the app. tree_id is an id from the trees database.
CREATE TABLE photos (
  tree_id TEXT NOT NULL,
  id TEXT NOT NULL,
  bytes INTEGER NOT NULL, -- both images together
  unused_since TEXT, -- null while the saved tree includes the photo; deleted a day after it stops
  full BLOB NOT NULL,
  thumb BLOB NOT NULL,
  PRIMARY KEY (tree_id, id)
);
-- Lets the limits be checked without reading the images.
CREATE INDEX photos_usage ON photos (tree_id, unused_since, bytes);
