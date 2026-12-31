-- =============================================================================
-- FUNZA — SQL complet (MMC SARL)
-- Supabase → SQL Editor → New query → coller CE fichier → Run
-- Ordre : 000 socle, 001 volume, 002 classes, 003 cartes NFC, 004 IA,
-- 005 comptes, 006 progression, 007 runtime web, 008 validation MMC.
-- Relancer 000 sur une base déjà créée peut échouer sur les policies.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 000_funza_core.sql
-- -----------------------------------------------------------------------------
-- FUNZA — socle multi-écoles (RLS par appartenance, pas par school_id client)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION funza_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS funza_schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  province TEXT NOT NULL DEFAULT 'Haut-Katanga',
  city TEXT,
  address TEXT,
  logo_url TEXT,
  subscription_plan TEXT NOT NULL DEFAULT 'starter'
    CHECK (subscription_plan IN ('starter', 'standard', 'premium')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT UNIQUE,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES funza_profiles (id) ON DELETE CASCADE,
  school_id UUID REFERENCES funza_schools (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN (
    'director', 'teacher', 'parent', 'student', 'accountant', 'provincial'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, school_id, role)
);

CREATE TABLE IF NOT EXISTS funza_academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (school_id, label)
);

CREATE TABLE IF NOT EXISTS funza_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  academic_year_id UUID NOT NULL REFERENCES funza_academic_years (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (school_id, academic_year_id, name)
);

CREATE TABLE IF NOT EXISTS funza_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  student_number TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  UNIQUE (school_id, student_number)
);

CREATE TABLE IF NOT EXISTS funza_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES funza_students (id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES funza_classes (id) ON DELETE CASCADE,
  academic_year_id UUID NOT NULL REFERENCES funza_academic_years (id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  UNIQUE (student_id, academic_year_id)
);

CREATE TABLE IF NOT EXISTS funza_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES funza_students (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES funza_profiles (id) ON DELETE CASCADE,
  relation TEXT NOT NULL DEFAULT 'parent',
  UNIQUE (student_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_funza_memberships_user ON funza_memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_funza_memberships_school ON funza_memberships (school_id);
CREATE INDEX IF NOT EXISTS idx_funza_students_school ON funza_students (school_id);
CREATE INDEX IF NOT EXISTS idx_funza_enrollments_class ON funza_enrollments (class_id);

DROP TRIGGER IF EXISTS trg_funza_schools_updated ON funza_schools;
CREATE TRIGGER trg_funza_schools_updated
  BEFORE UPDATE ON funza_schools
  FOR EACH ROW EXECUTE FUNCTION funza_set_updated_at();

DROP TRIGGER IF EXISTS trg_funza_profiles_updated ON funza_profiles;
CREATE TRIGGER trg_funza_profiles_updated
  BEFORE UPDATE ON funza_profiles
  FOR EACH ROW EXECUTE FUNCTION funza_set_updated_at();

CREATE OR REPLACE FUNCTION funza_is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_super_admin FROM funza_profiles WHERE id = auth.uid()),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION funza_school_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT school_id
  FROM funza_memberships
  WHERE user_id = auth.uid()
    AND school_id IS NOT NULL;
$$;

ALTER TABLE funza_schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_guardians ENABLE ROW LEVEL SECURITY;

CREATE POLICY schools_member_select ON funza_schools
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR id IN (SELECT funza_school_ids()));

CREATE POLICY schools_super_write ON funza_schools
  FOR ALL TO authenticated
  USING (funza_is_super_admin())
  WITH CHECK (funza_is_super_admin());

CREATE POLICY profiles_self ON funza_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR funza_is_super_admin());

CREATE POLICY memberships_own ON funza_memberships
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR funza_is_super_admin());

CREATE POLICY years_member ON funza_academic_years
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY classes_member ON funza_classes
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY students_member ON funza_students
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY enrollments_member ON funza_enrollments
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY guardians_member ON funza_guardians
  FOR SELECT TO authenticated
  USING (
    funza_is_super_admin()
    OR user_id = auth.uid()
    OR school_id IN (SELECT funza_school_ids())
  );

-- -----------------------------------------------------------------------------
-- 001_funza_scale.sql
-- -----------------------------------------------------------------------------
-- FUNZA — volume et isolation multi-écoles
-- Une école ne lit jamais les élèves d'une autre.
-- Un parent ne lit que ses enfants.
-- Aucune lecture d'élèves ne dépasse 40 lignes.

ALTER TABLE funza_schools
  ADD COLUMN IF NOT EXISTS student_count BIGINT NOT NULL DEFAULT 0;

ALTER TABLE funza_schools
  DROP CONSTRAINT IF EXISTS funza_schools_student_count_nonneg;
ALTER TABLE funza_schools
  ADD CONSTRAINT funza_schools_student_count_nonneg CHECK (student_count >= 0);

ALTER TABLE funza_students
  DROP CONSTRAINT IF EXISTS funza_students_number_not_blank;
ALTER TABLE funza_students
  ADD CONSTRAINT funza_students_number_not_blank
  CHECK (student_number IS NULL OR length(btrim(student_number)) > 0);

UPDATE funza_schools s
SET student_count = (
  SELECT count(*) FROM funza_students st WHERE st.school_id = s.id
);

CREATE UNIQUE INDEX IF NOT EXISTS funza_students_id_school_uidx
  ON funza_students (id, school_id);
CREATE UNIQUE INDEX IF NOT EXISTS funza_classes_id_school_uidx
  ON funza_classes (id, school_id);
CREATE UNIQUE INDEX IF NOT EXISTS funza_years_id_school_uidx
  ON funza_academic_years (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS funza_one_current_year
  ON funza_academic_years (school_id) WHERE is_current;

CREATE UNIQUE INDEX IF NOT EXISTS funza_memberships_without_school_uidx
  ON funza_memberships (user_id, role) WHERE school_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_funza_students_directory
  ON funza_students (school_id, last_name, first_name, id);
CREATE INDEX IF NOT EXISTS idx_funza_guardians_user
  ON funza_guardians (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_funza_enrollments_school_year
  ON funza_enrollments (school_id, academic_year_id, status);
CREATE INDEX IF NOT EXISTS idx_funza_classes_school_year
  ON funza_classes (school_id, academic_year_id);
CREATE INDEX IF NOT EXISTS idx_funza_years_school
  ON funza_academic_years (school_id);

-- Empêche d'inscrire un élève de l'école A dans une classe de l'école B.
ALTER TABLE funza_enrollments
  DROP CONSTRAINT IF EXISTS funza_enrollments_student_same_school;
ALTER TABLE funza_enrollments
  ADD CONSTRAINT funza_enrollments_student_same_school
  FOREIGN KEY (student_id, school_id)
  REFERENCES funza_students (id, school_id)
  ON DELETE CASCADE;

ALTER TABLE funza_enrollments
  DROP CONSTRAINT IF EXISTS funza_enrollments_class_same_school;
ALTER TABLE funza_enrollments
  ADD CONSTRAINT funza_enrollments_class_same_school
  FOREIGN KEY (class_id, school_id)
  REFERENCES funza_classes (id, school_id)
  ON DELETE CASCADE;

ALTER TABLE funza_enrollments
  DROP CONSTRAINT IF EXISTS funza_enrollments_year_same_school;
ALTER TABLE funza_enrollments
  ADD CONSTRAINT funza_enrollments_year_same_school
  FOREIGN KEY (academic_year_id, school_id)
  REFERENCES funza_academic_years (id, school_id)
  ON DELETE CASCADE;

ALTER TABLE funza_classes
  DROP CONSTRAINT IF EXISTS funza_classes_year_same_school;
ALTER TABLE funza_classes
  ADD CONSTRAINT funza_classes_year_same_school
  FOREIGN KEY (academic_year_id, school_id)
  REFERENCES funza_academic_years (id, school_id)
  ON DELETE CASCADE;

ALTER TABLE funza_guardians
  DROP CONSTRAINT IF EXISTS funza_guardians_student_same_school;
ALTER TABLE funza_guardians
  ADD CONSTRAINT funza_guardians_student_same_school
  FOREIGN KEY (student_id, school_id)
  REFERENCES funza_students (id, school_id)
  ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION funza_students_count_ins()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE funza_schools s
  SET student_count = s.student_count + c.n
  FROM (SELECT school_id, count(*) AS n FROM new_rows GROUP BY school_id) c
  WHERE s.id = c.school_id;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION funza_students_count_del()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE funza_schools s
  SET student_count = s.student_count - c.n
  FROM (SELECT school_id, count(*) AS n FROM old_rows GROUP BY school_id) c
  WHERE s.id = c.school_id;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION funza_students_count_upd()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE funza_schools s
  SET student_count = s.student_count - c.n
  FROM (
    SELECT o.school_id, count(*) AS n
    FROM old_rows o
    JOIN new_rows n ON n.id = o.id
    WHERE o.school_id IS DISTINCT FROM n.school_id
    GROUP BY o.school_id
  ) c
  WHERE s.id = c.school_id;

  UPDATE funza_schools s
  SET student_count = s.student_count + c.n
  FROM (
    SELECT n.school_id, count(*) AS n
    FROM old_rows o
    JOIN new_rows n ON n.id = o.id
    WHERE o.school_id IS DISTINCT FROM n.school_id
    GROUP BY n.school_id
  ) c
  WHERE s.id = c.school_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_funza_students_count_ins ON funza_students;
CREATE TRIGGER trg_funza_students_count_ins
  AFTER INSERT ON funza_students
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION funza_students_count_ins();

DROP TRIGGER IF EXISTS trg_funza_students_count_del ON funza_students;
CREATE TRIGGER trg_funza_students_count_del
  AFTER DELETE ON funza_students
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION funza_students_count_del();

DROP TRIGGER IF EXISTS trg_funza_students_count_upd ON funza_students;
CREATE TRIGGER trg_funza_students_count_upd
  AFTER UPDATE ON funza_students
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION funza_students_count_upd();

DROP POLICY IF EXISTS schools_member_select ON funza_schools;
DROP POLICY IF EXISTS schools_super_write ON funza_schools;
DROP POLICY IF EXISTS profiles_self ON funza_profiles;
DROP POLICY IF EXISTS memberships_own ON funza_memberships;
DROP POLICY IF EXISTS years_member ON funza_academic_years;
DROP POLICY IF EXISTS classes_member ON funza_classes;
DROP POLICY IF EXISTS students_member ON funza_students;
DROP POLICY IF EXISTS enrollments_member ON funza_enrollments;
DROP POLICY IF EXISTS guardians_member ON funza_guardians;

CREATE POLICY schools_member_select ON funza_schools
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR id IN (SELECT funza_school_ids())
  );

CREATE POLICY schools_super_write ON funza_schools
  FOR ALL TO authenticated
  USING ((SELECT funza_is_super_admin()))
  WITH CHECK ((SELECT funza_is_super_admin()));

CREATE POLICY profiles_self ON funza_profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT funza_is_super_admin()));

CREATE POLICY memberships_own ON funza_memberships
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT funza_is_super_admin()));

CREATE POLICY years_member ON funza_academic_years
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (SELECT funza_school_ids())
  );

CREATE POLICY classes_member ON funza_classes
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (SELECT funza_school_ids())
  );

CREATE POLICY students_select ON funza_students
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher', 'accountant')
    )
    OR id IN (
      SELECT g.student_id
      FROM funza_guardians g
      WHERE g.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY students_director_write ON funza_students
  FOR ALL TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role = 'director'
    )
  )
  WITH CHECK (
    (SELECT funza_is_super_admin())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role = 'director'
    )
  );

CREATE POLICY enrollments_select ON funza_enrollments
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher', 'accountant')
    )
    OR student_id IN (
      SELECT g.student_id
      FROM funza_guardians g
      WHERE g.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY guardians_select ON funza_guardians
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR user_id = (SELECT auth.uid())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher', 'accountant')
    )
  );

CREATE OR REPLACE FUNCTION funza_list_students(
  p_school uuid,
  p_after_last_name text DEFAULT NULL,
  p_after_first_name text DEFAULT NULL,
  p_after_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 40,
  p_prefix text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  school_id uuid,
  student_number text,
  first_name text,
  last_name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT s.id, s.school_id, s.student_number, s.first_name, s.last_name
  FROM funza_students s
  WHERE s.school_id = p_school
    AND (
      p_prefix IS NULL
      OR btrim(p_prefix) = ''
      OR s.last_name ILIKE btrim(p_prefix) || '%'
    )
    AND (
      p_after_id IS NULL
      OR (s.last_name, s.first_name, s.id)
        > (p_after_last_name, p_after_first_name, p_after_id)
    )
  ORDER BY s.last_name, s.first_name, s.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 40), 1), 40);
$$;

CREATE OR REPLACE FUNCTION funza_my_children()
RETURNS TABLE (
  id uuid,
  school_id uuid,
  student_number text,
  first_name text,
  last_name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT s.id, s.school_id, s.student_number, s.first_name, s.last_name
  FROM funza_guardians g
  JOIN funza_students s
    ON s.id = g.student_id
   AND s.school_id = g.school_id
  WHERE g.user_id = (SELECT auth.uid())
  ORDER BY s.last_name, s.first_name, s.id
  LIMIT 40;
$$;

REVOKE ALL ON FUNCTION funza_list_students(uuid, text, text, uuid, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION funza_my_children() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION funza_list_students(uuid, text, text, uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION funza_my_children() TO authenticated;

-- -----------------------------------------------------------------------------
-- 002_funza_class_roster.sql
-- -----------------------------------------------------------------------------
-- Une classe en RDC peut compter jusqu'à 70 élèves.
-- L'appel de la classe les renvoie ensemble. Le registre de l'école reste paginé.

CREATE OR REPLACE FUNCTION funza_list_class_students(
  p_class uuid,
  p_after_last_name text DEFAULT NULL,
  p_after_first_name text DEFAULT NULL,
  p_after_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 70
)
RETURNS TABLE (
  id uuid,
  school_id uuid,
  student_number text,
  first_name text,
  last_name text,
  class_id uuid
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT s.id, s.school_id, s.student_number, s.first_name, s.last_name, e.class_id
  FROM funza_enrollments e
  JOIN funza_students s
    ON s.id = e.student_id
   AND s.school_id = e.school_id
  WHERE e.class_id = p_class
    AND e.status = 'active'
    AND (
      p_after_id IS NULL
      OR (s.last_name, s.first_name, s.id)
        > (p_after_last_name, p_after_first_name, p_after_id)
    )
  ORDER BY s.last_name, s.first_name, s.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 70), 1), 70);
$$;

REVOKE ALL ON FUNCTION funza_list_class_students(uuid, text, text, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION funza_list_class_students(uuid, text, text, uuid, integer) TO authenticated;

-- -----------------------------------------------------------------------------
-- 003_funza_nfc_cards.sql
-- -----------------------------------------------------------------------------
-- Carte PVC NFC de présence.
-- L'identifiant de la puce est unique au monde.
-- La carte ne peut pas sortir de l'école de l'élève.

CREATE TABLE IF NOT EXISTS funza_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  card_number TEXT NOT NULL,
  nfc_uid TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'lost', 'blocked')),
  issued_on DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (school_id, card_number),
  UNIQUE (nfc_uid),
  UNIQUE (id, school_id),
  CONSTRAINT funza_cards_student_same_school
    FOREIGN KEY (student_id, school_id)
    REFERENCES funza_students (id, school_id)
    ON DELETE CASCADE,
  CONSTRAINT funza_cards_number_not_blank
    CHECK (length(btrim(card_number)) > 0),
  CONSTRAINT funza_cards_uid_not_blank
    CHECK (length(btrim(nfc_uid)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS funza_cards_one_active
  ON funza_cards (student_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_funza_cards_school
  ON funza_cards (school_id, status);

CREATE TABLE IF NOT EXISTS funza_card_taps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL,
  card_id UUID NOT NULL,
  student_id UUID NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  tapped_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT funza_card_taps_card_same_school
    FOREIGN KEY (card_id, school_id)
    REFERENCES funza_cards (id, school_id)
    ON DELETE CASCADE,
  CONSTRAINT funza_card_taps_student_same_school
    FOREIGN KEY (student_id, school_id)
    REFERENCES funza_students (id, school_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_funza_card_taps_day
  ON funza_card_taps (school_id, student_id, tapped_at DESC);

ALTER TABLE funza_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_card_taps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cards_select ON funza_cards;
CREATE POLICY cards_select ON funza_cards
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher', 'accountant')
    )
    OR student_id IN (
      SELECT g.student_id
      FROM funza_guardians g
      WHERE g.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS card_taps_select ON funza_card_taps;
CREATE POLICY card_taps_select ON funza_card_taps
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher', 'accountant')
    )
    OR student_id IN (
      SELECT g.student_id
      FROM funza_guardians g
      WHERE g.user_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION funza_read_nfc_card(p_nfc_uid text)
RETURNS TABLE (
  student_id uuid,
  school_id uuid,
  first_name text,
  last_name text,
  card_number text,
  direction text,
  tapped_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card funza_cards%ROWTYPE;
  v_student funza_students%ROWTYPE;
  v_last text;
  v_direction text;
BEGIN
  SELECT * INTO v_card
  FROM funza_cards
  WHERE nfc_uid = btrim(p_nfc_uid)
    AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'carte inconnue';
  END IF;

  IF NOT funza_is_super_admin() AND NOT EXISTS (
    SELECT 1
    FROM funza_memberships m
    WHERE m.user_id = auth.uid()
      AND m.school_id = v_card.school_id
      AND m.role IN ('director', 'teacher', 'accountant')
  ) THEN
    RAISE EXCEPTION 'carte hors de votre école';
  END IF;

  SELECT * INTO v_student
  FROM funza_students
  WHERE id = v_card.student_id
    AND school_id = v_card.school_id;

  SELECT t.direction INTO v_last
  FROM funza_card_taps t
  WHERE t.card_id = v_card.id
    AND t.tapped_at >= date_trunc('day', now())
  ORDER BY t.tapped_at DESC
  LIMIT 1;

  v_direction := CASE WHEN v_last = 'in' THEN 'out' ELSE 'in' END;

  INSERT INTO funza_card_taps (school_id, card_id, student_id, direction)
  VALUES (v_card.school_id, v_card.id, v_card.student_id, v_direction);

  RETURN QUERY
  SELECT
    v_student.id,
    v_student.school_id,
    v_student.first_name,
    v_student.last_name,
    v_card.card_number,
    v_direction,
    now();
END;
$$;

REVOKE ALL ON FUNCTION funza_read_nfc_card(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION funza_read_nfc_card(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 004_funza_ai.sql
-- -----------------------------------------------------------------------------
-- FUNZA AI — conversations, progression, RAG pédagogique.
-- Les données scolaires restent isolées par école.
-- La bibliothèque nationale peut être partagée (school_id NULL).

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS funza_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES funza_schools (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  cycle TEXT NOT NULL DEFAULT 'secondaire',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_curricula (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES funza_schools (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  grade TEXT NOT NULL,
  subject TEXT NOT NULL,
  official BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES funza_schools (id) ON DELETE CASCADE,
  curriculum_id UUID REFERENCES funza_curricula (id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  grade TEXT NOT NULL,
  subject TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_rag_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES funza_schools (id) ON DELETE CASCADE,
  lesson_id UUID REFERENCES funza_lessons (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  user_id UUID REFERENCES funza_profiles (id) ON DELETE SET NULL,
  module TEXT NOT NULL CHECK (module IN ('tutor', 'teacher', 'exam', 'analytics')),
  title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES funza_ai_conversations (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_ai_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  user_id UUID REFERENCES funza_profiles (id) ON DELETE SET NULL,
  module TEXT NOT NULL,
  tokens INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS funza_learning_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  subject TEXT NOT NULL,
  mastery INTEGER NOT NULL DEFAULT 0 CHECK (mastery BETWEEN 0 AND 100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, subject),
  CONSTRAINT funza_progress_student_same_school
    FOREIGN KEY (student_id, school_id)
    REFERENCES funza_students (id, school_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS funza_ai_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES funza_ai_conversations (id) ON DELETE SET NULL,
  rating TEXT NOT NULL CHECK (rating IN ('clear', 'unclear', 'other_example')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_funza_rag_school ON funza_rag_chunks (school_id, subject, grade);
CREATE INDEX IF NOT EXISTS idx_funza_ai_conversations_school ON funza_ai_conversations (school_id, module);
CREATE INDEX IF NOT EXISTS idx_funza_ai_messages_conversation ON funza_ai_messages (conversation_id, created_at);

ALTER TABLE funza_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_curricula ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_rag_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_ai_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_ai_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY subjects_member ON funza_subjects
  FOR SELECT TO authenticated
  USING (school_id IS NULL OR funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY curricula_member ON funza_curricula
  FOR SELECT TO authenticated
  USING (school_id IS NULL OR funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY lessons_member ON funza_lessons
  FOR SELECT TO authenticated
  USING (school_id IS NULL OR funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY rag_member ON funza_rag_chunks
  FOR SELECT TO authenticated
  USING (school_id IS NULL OR funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY ai_conversations_member ON funza_ai_conversations
  FOR ALL TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()))
  WITH CHECK (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY ai_messages_member ON funza_ai_messages
  FOR ALL TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()))
  WITH CHECK (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY ai_usage_member ON funza_ai_usage
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY progress_member ON funza_learning_progress
  FOR SELECT TO authenticated
  USING (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

CREATE POLICY feedback_member ON funza_ai_feedback
  FOR INSERT TO authenticated
  WITH CHECK (funza_is_super_admin() OR school_id IN (SELECT funza_school_ids()));

-- -----------------------------------------------------------------------------
-- 005_funza_account_rls.sql
-- -----------------------------------------------------------------------------
-- FUNZA AI — compte, nom affiché, isolation RLS.
-- Le school_id envoyé par le client n'autorise rien.
-- L'accès vient de auth.uid() + funza_memberships.
-- Un élève ne lit que son profil, son école, et ses propres conversations.

ALTER TABLE funza_students
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES funza_profiles (id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS funza_students_user_school_uidx
  ON funza_students (user_id, school_id)
  WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS funza_ai_accounts (
  user_id UUID PRIMARY KEY REFERENCES funza_profiles (id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'parent', 'director')),
  grade TEXT NOT NULL DEFAULT '5e Secondaire',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE funza_ai_messages
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES funza_profiles (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_funza_ai_accounts_school ON funza_ai_accounts (school_id, role);
CREATE INDEX IF NOT EXISTS idx_funza_ai_conversations_user ON funza_ai_conversations (user_id, school_id);
CREATE INDEX IF NOT EXISTS idx_funza_students_user ON funza_students (user_id);

DROP TRIGGER IF EXISTS trg_funza_ai_accounts_updated ON funza_ai_accounts;
CREATE TRIGGER trg_funza_ai_accounts_updated
  BEFORE UPDATE ON funza_ai_accounts
  FOR EACH ROW EXECUTE FUNCTION funza_set_updated_at();

CREATE OR REPLACE FUNCTION funza_handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO funza_profiles (id, full_name, phone, is_super_admin)
  VALUES (
    NEW.id,
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.phone,
    FALSE
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_funza_auth_user_created ON auth.users;
CREATE TRIGGER trg_funza_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION funza_handle_new_user();

CREATE OR REPLACE FUNCTION funza_protect_profile_flags()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id <> OLD.id THEN
    RAISE EXCEPTION 'Le profil ne peut pas changer de titulaire.';
  END IF;
  IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin AND NOT funza_is_super_admin() THEN
    RAISE EXCEPTION 'Seul un super admin peut modifier ce droit.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_funza_protect_profile_flags ON funza_profiles;
CREATE TRIGGER trg_funza_protect_profile_flags
  BEFORE UPDATE ON funza_profiles
  FOR EACH ROW EXECUTE FUNCTION funza_protect_profile_flags();

CREATE OR REPLACE FUNCTION funza_list_active_schools()
RETURNS TABLE (
  id UUID,
  name TEXT,
  city TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.name, s.city
  FROM funza_schools s
  WHERE s.status = 'active'
  ORDER BY s.name;
$$;

CREATE OR REPLACE FUNCTION funza_ai_register(
  p_full_name TEXT,
  p_school UUID,
  p_role TEXT,
  p_grade TEXT
)
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  school_id UUID,
  school_name TEXT,
  role TEXT,
  grade TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT := btrim(p_full_name);
  v_role TEXT := lower(btrim(p_role));
  v_grade TEXT := COALESCE(NULLIF(btrim(p_grade), ''), '5e Secondaire');
  v_school_name TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Connexion requise.';
  END IF;
  IF v_name IS NULL OR length(v_name) < 2 THEN
    RAISE EXCEPTION 'Le nom du compte est obligatoire.';
  END IF;
  IF v_role NOT IN ('student', 'teacher', 'parent', 'director') THEN
    RAISE EXCEPTION 'Rôle inconnu.';
  END IF;

  SELECT s.name INTO v_school_name
  FROM funza_schools s
  WHERE s.id = p_school
    AND s.status = 'active';

  IF v_school_name IS NULL THEN
    RAISE EXCEPTION 'École introuvable ou inactive.';
  END IF;

  INSERT INTO funza_profiles (id, full_name, is_super_admin)
  VALUES (v_uid, v_name, FALSE)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name
    WHERE funza_profiles.id = v_uid;

  INSERT INTO funza_memberships (user_id, school_id, role)
  VALUES (v_uid, p_school, v_role)
  ON CONFLICT (user_id, school_id, role) DO NOTHING;

  INSERT INTO funza_ai_accounts (user_id, school_id, role, grade)
  VALUES (v_uid, p_school, v_role, v_grade)
  ON CONFLICT (user_id) DO UPDATE
    SET school_id = EXCLUDED.school_id,
        role = EXCLUDED.role,
        grade = EXCLUDED.grade
    WHERE funza_ai_accounts.user_id = v_uid;

  IF v_role = 'student' THEN
    INSERT INTO funza_students (school_id, user_id, first_name, last_name, student_number)
    VALUES (
      p_school,
      v_uid,
      split_part(v_name, ' ', 1),
      COALESCE(NULLIF(btrim(substr(v_name, length(split_part(v_name, ' ', 1)) + 1)), ''), v_name),
      'AI-' || substr(replace(v_uid::text, '-', ''), 1, 8)
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN QUERY
  SELECT v_uid, v_name, p_school, v_school_name, v_role, v_grade;
END;
$$;

CREATE OR REPLACE FUNCTION funza_my_ai_account()
RETURNS TABLE (
  user_id UUID,
  full_name TEXT,
  school_id UUID,
  school_name TEXT,
  role TEXT,
  grade TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.user_id,
    p.full_name,
    a.school_id,
    s.name,
    a.role,
    a.grade
  FROM funza_ai_accounts a
  JOIN funza_profiles p ON p.id = a.user_id
  JOIN funza_schools s ON s.id = a.school_id
  WHERE a.user_id = auth.uid()
    AND a.school_id IN (SELECT funza_school_ids());
$$;

REVOKE ALL ON FUNCTION funza_list_active_schools() FROM PUBLIC;
REVOKE ALL ON FUNCTION funza_ai_register(TEXT, UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION funza_my_ai_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION funza_list_active_schools() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION funza_ai_register(TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION funza_my_ai_account() TO authenticated;

ALTER TABLE funza_ai_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_self ON funza_profiles;
DROP POLICY IF EXISTS profiles_insert_self ON funza_profiles;
DROP POLICY IF EXISTS profiles_update_self ON funza_profiles;

CREATE POLICY profiles_self ON funza_profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT funza_is_super_admin()));

CREATE POLICY profiles_insert_self ON funza_profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()) AND is_super_admin = FALSE);

CREATE POLICY profiles_update_self ON funza_profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS students_select ON funza_students;
CREATE POLICY students_select ON funza_students
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR user_id = (SELECT auth.uid())
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher', 'accountant')
    )
    OR id IN (
      SELECT g.student_id
      FROM funza_guardians g
      WHERE g.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS ai_accounts_own ON funza_ai_accounts;
CREATE POLICY ai_accounts_own ON funza_ai_accounts
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT funza_is_super_admin())
    OR (
      school_id IN (
        SELECT m.school_id
        FROM funza_memberships m
        WHERE m.user_id = (SELECT auth.uid())
          AND m.role = 'director'
      )
    )
  );

DROP POLICY IF EXISTS ai_conversations_member ON funza_ai_conversations;
CREATE POLICY ai_conversations_own ON funza_ai_conversations
  FOR ALL TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR (
      user_id = (SELECT auth.uid())
      AND school_id IN (SELECT funza_school_ids())
    )
  )
  WITH CHECK (
    (SELECT funza_is_super_admin())
    OR (
      user_id = (SELECT auth.uid())
      AND school_id IN (SELECT funza_school_ids())
    )
  );

DROP POLICY IF EXISTS ai_messages_member ON funza_ai_messages;
CREATE POLICY ai_messages_own ON funza_ai_messages
  FOR ALL TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR (
      school_id IN (SELECT funza_school_ids())
      AND conversation_id IN (
        SELECT c.id
        FROM funza_ai_conversations c
        WHERE c.user_id = (SELECT auth.uid())
          AND c.school_id = funza_ai_messages.school_id
      )
    )
  )
  WITH CHECK (
    (SELECT funza_is_super_admin())
    OR (
      school_id IN (SELECT funza_school_ids())
      AND conversation_id IN (
        SELECT c.id
        FROM funza_ai_conversations c
        WHERE c.user_id = (SELECT auth.uid())
          AND c.school_id = funza_ai_messages.school_id
      )
    )
  );

DROP POLICY IF EXISTS ai_usage_member ON funza_ai_usage;
CREATE POLICY ai_usage_own ON funza_ai_usage
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR user_id = (SELECT auth.uid())
    OR (
      school_id IN (
        SELECT m.school_id
        FROM funza_memberships m
        WHERE m.user_id = (SELECT auth.uid())
          AND m.role = 'director'
      )
    )
  );

DROP POLICY IF EXISTS progress_member ON funza_learning_progress;
CREATE POLICY progress_select ON funza_learning_progress
  FOR SELECT TO authenticated
  USING (
    (SELECT funza_is_super_admin())
    OR student_id IN (
      SELECT st.id
      FROM funza_students st
      WHERE st.user_id = (SELECT auth.uid())
        AND st.school_id = funza_learning_progress.school_id
    )
    OR student_id IN (
      SELECT g.student_id
      FROM funza_guardians g
      WHERE g.user_id = (SELECT auth.uid())
    )
    OR school_id IN (
      SELECT m.school_id
      FROM funza_memberships m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.role IN ('director', 'teacher')
    )
  );

DROP POLICY IF EXISTS feedback_member ON funza_ai_feedback;
CREATE POLICY feedback_insert_own ON funza_ai_feedback
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT funza_is_super_admin())
    OR (
      school_id IN (SELECT funza_school_ids())
      AND (
        conversation_id IS NULL
        OR conversation_id IN (
          SELECT c.id
          FROM funza_ai_conversations c
          WHERE c.user_id = (SELECT auth.uid())
            AND c.school_id = funza_ai_feedback.school_id
        )
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 006_funza_progress_rls.sql
-- -----------------------------------------------------------------------------
-- FUNZA AI — progression élève, isolée par auth.uid() et école.
-- Le client n'envoie jamais un school_id pour autoriser l'accès.

CREATE TABLE IF NOT EXISTS funza_ai_progress (
  user_id UUID NOT NULL REFERENCES funza_profiles (id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  lessons INTEGER NOT NULL DEFAULT 0,
  exercises INTEGER NOT NULL DEFAULT 0,
  corrections INTEGER NOT NULL DEFAULT 0,
  exam_best INTEGER,
  exam_attempts INTEGER NOT NULL DEFAULT 0,
  subjects JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, school_id)
);

CREATE INDEX IF NOT EXISTS idx_funza_ai_progress_school ON funza_ai_progress (school_id, user_id);

ALTER TABLE funza_ai_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS funza_ai_progress_own ON funza_ai_progress;
CREATE POLICY funza_ai_progress_own ON funza_ai_progress
  FOR ALL
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM funza_memberships m
      WHERE m.user_id = auth.uid()
        AND m.school_id = funza_ai_progress.school_id
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM funza_memberships m
      WHERE m.user_id = auth.uid()
        AND m.school_id = funza_ai_progress.school_id
    )
  );

-- -----------------------------------------------------------------------------
-- 007_funza_ai_runtime.sql
-- -----------------------------------------------------------------------------
-- FUNZA AI — runtime web : slug d'école, conversations riches, prépas, avatars.
-- Le serveur Next.js parle à ces tables avec la clé service, jamais le navigateur.
-- Le school_id client n'autorise rien : l'API relit toujours le compte connecté.

ALTER TABLE funza_schools
  ADD COLUMN IF NOT EXISTS slug TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS funza_schools_slug_uidx
  ON funza_schools (slug)
  WHERE slug IS NOT NULL;

INSERT INTO funza_schools (name, city, status, slug)
SELECT 'École Saint Joseph', 'Lubumbashi', 'active', 'sj-lushi'
WHERE NOT EXISTS (SELECT 1 FROM funza_schools WHERE slug = 'sj-lushi');

INSERT INTO funza_schools (name, city, status, slug)
SELECT 'Collège Mwanga', 'Kampemba', 'active', 'mk-kamp'
WHERE NOT EXISTS (SELECT 1 FROM funza_schools WHERE slug = 'mk-kamp');

UPDATE funza_schools
SET status = 'active'
WHERE slug IN ('sj-lushi', 'mk-kamp');

ALTER TABLE funza_ai_conversations
  ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT 'Maths',
  ADD COLUMN IF NOT EXISTS preview TEXT NOT NULL DEFAULT '';

ALTER TABLE funza_ai_messages
  ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS funza_ai_teacher_preps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES funza_profiles (id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES funza_schools (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('interrogation', 'dictee', 'lecon', 'quiz', 'correction')),
  prompt TEXT NOT NULL DEFAULT '',
  reply JSONB NOT NULL,
  validated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_funza_ai_teacher_preps_owner
  ON funza_ai_teacher_preps (user_id, school_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_funza_ai_teacher_preps_updated ON funza_ai_teacher_preps;
CREATE TRIGGER trg_funza_ai_teacher_preps_updated
  BEFORE UPDATE ON funza_ai_teacher_preps
  FOR EACH ROW EXECUTE FUNCTION funza_set_updated_at();

CREATE TABLE IF NOT EXISTS funza_ai_avatars (
  user_id UUID PRIMARY KEY REFERENCES funza_profiles (id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE funza_ai_teacher_preps ENABLE ROW LEVEL SECURITY;
ALTER TABLE funza_ai_avatars ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_teacher_preps_own ON funza_ai_teacher_preps;
CREATE POLICY ai_teacher_preps_own ON funza_ai_teacher_preps
  FOR ALL TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND school_id IN (SELECT funza_school_ids())
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND school_id IN (SELECT funza_school_ids())
  );

DROP POLICY IF EXISTS ai_avatars_own ON funza_ai_avatars;
CREATE POLICY ai_avatars_own ON funza_ai_avatars
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION funza_list_active_schools()
RETURNS TABLE (
  id UUID,
  name TEXT,
  city TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.name, s.city
  FROM funza_schools s
  WHERE s.status = 'active'
  ORDER BY s.name;
$$;

-- -----------------------------------------------------------------------------
-- 008_funza_mmc_access.sql
-- -----------------------------------------------------------------------------
-- FUNZA MMC — validation des écoles et des accès.
-- Un compte FUNZA AI reste pending tant que MMC n'a pas accordé l'accès.

ALTER TABLE funza_ai_accounts
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'refused', 'suspended'));

CREATE INDEX IF NOT EXISTS idx_funza_ai_accounts_status
  ON funza_ai_accounts (status, school_id);

-- =============================================================================
-- Fin FUNZA
-- =============================================================================
