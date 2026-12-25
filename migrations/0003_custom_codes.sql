-- A tree's code can be one someone made up, such as "halefamily", with an optional password, instead of a random one.
-- edit_code_hash is then the hash of the key that devices get for opening the tree with it.
ALTER TABLE trees ADD COLUMN custom_code TEXT; -- null while the code is a random one
ALTER TABLE trees ADD COLUMN custom_password INTEGER NOT NULL DEFAULT 0; -- 1 if it needs a password
ALTER TABLE trees ADD COLUMN custom_salt TEXT;
CREATE UNIQUE INDEX trees_custom_code ON trees (custom_code);
