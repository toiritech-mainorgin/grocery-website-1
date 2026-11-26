-- দামের একক লেবেল: 'কেজি' বা কাস্টম (কৌটা/বোতল/লিটার…) — খালি মানে একক ছাড়া সাধারণ দাম
ALTER TABLE products ADD COLUMN unit_label TEXT NOT NULL DEFAULT '';
