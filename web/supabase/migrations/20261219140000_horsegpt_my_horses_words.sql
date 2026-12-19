-- My Horses (StableBook) change file E1: one words list with labels per language (spec Section 6.9, D9; build
-- package W5). Each word on a list (species, sex, breed, colour, tie role, job, record kind) is a key; its label and
-- spellings live per language in word_labels: mare / yegua, chestnut / alazán, Quarter Horse / Cuarto de Milla / QH.
-- Saving keeps the key, so an owner set to English and a barn worker set to Spanish see the same record in their own
-- words. English and Spanish ship today; more languages are rows Admin adds (logged), not code.
-- New checks point at the list beside the old fixed checks on animals (which stay; removing them is C1/C2, D8).
-- Undo: undo/UNDO_20261219140000_horsegpt_my_horses_words.sql (removes the trigger, functions, read rules and
-- switch; the two tables stay unused).
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt.word_list (
  list text not null check (list in ('species', 'sex', 'breed', 'color', 'tie_role', 'job', 'record_kind')),
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (list, key)
);
create table if not exists horsegpt.word_labels (
  list text not null,
  key text not null,
  language text not null check (language ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  aliases text[] not null default '{}'::text[],
  updated_at timestamptz not null default now(),
  primary key (list, key, language),
  foreign key (list, key) references horsegpt.word_list (list, key) on delete cascade
);
alter table horsegpt.word_list enable row level security;
alter table horsegpt.word_labels enable row level security;
create policy word_list_read on horsegpt.word_list for select to anon, authenticated using (active or horsegpt.is_admin());
create policy word_labels_read on horsegpt.word_labels for select to anon, authenticated using (true);
grant select on horsegpt.word_list, horsegpt.word_labels to anon, authenticated;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('my_horses_words_on', true, true, 'My Horses: off makes voice and pick lists fall back to English labels (saved keys are kept).')
on conflict (key) do nothing;

insert into horsegpt.word_list (list, key, sort) values
  ('species', 'horse', 0),
  ('species', 'donkey', 10),
  ('species', 'mule', 20),
  ('species', 'other', 30),
  ('sex', 'mare', 0),
  ('sex', 'stallion', 10),
  ('sex', 'gelding', 20),
  ('sex', 'filly', 30),
  ('sex', 'colt', 40),
  ('sex', 'unknown', 50),
  ('job', 'broodmare', 0),
  ('job', 'stallion', 10),
  ('job', 'in_training', 20),
  ('job', 'competing', 30),
  ('job', 'young', 40),
  ('job', 'retired', 50),
  ('job', 'for_sale', 60),
  ('job', 'lesson', 70),
  ('job', 'ranch', 80),
  ('job', 'pleasure', 90),
  ('job', 'other', 100),
  ('tie_role', 'owner', 0),
  ('tie_role', 'co_owner', 10),
  ('tie_role', 'breeder', 20),
  ('tie_role', 'rider', 30),
  ('tie_role', 'trainer', 40),
  ('tie_role', 'lessee', 50),
  ('tie_role', 'lessor', 60),
  ('tie_role', 'nominator', 70),
  ('tie_role', 'stallion_manager', 80),
  ('tie_role', 'standing_location', 90),
  ('tie_role', 'lives_at', 100),
  ('tie_role', 'media_manager', 110),
  ('tie_role', 'barn_manager', 120),
  ('tie_role', 'agent', 130),
  ('tie_role', 'vet', 140),
  ('tie_role', 'care', 150),
  ('tie_role', 'staff', 160),
  ('tie_role', 'client', 170),
  ('tie_role', 'other', 180),
  ('color', 'bay', 0),
  ('color', 'chestnut', 10),
  ('color', 'sorrel', 20),
  ('color', 'black', 30),
  ('color', 'brown', 40),
  ('color', 'gray', 50),
  ('color', 'palomino', 60),
  ('color', 'buckskin', 70),
  ('color', 'dun', 80),
  ('color', 'red_dun', 90),
  ('color', 'grullo', 100),
  ('color', 'red_roan', 110),
  ('color', 'blue_roan', 120),
  ('color', 'bay_roan', 130),
  ('color', 'perlino', 140),
  ('color', 'cremello', 150),
  ('color', 'white', 160),
  ('color', 'pinto', 170),
  ('color', 'appaloosa', 180),
  ('color', 'champagne', 190),
  ('breed', 'quarter_horse', 0),
  ('breed', 'paint_horse', 10),
  ('breed', 'thoroughbred', 20),
  ('breed', 'appaloosa', 30),
  ('breed', 'arabian', 40),
  ('breed', 'half_arabian', 50),
  ('breed', 'morgan', 60),
  ('breed', 'mustang', 70),
  ('breed', 'palomino_horse', 80),
  ('breed', 'buckskin', 90),
  ('breed', 'pony_of_the_americas', 100),
  ('breed', 'tennessee_walking_horse', 110),
  ('breed', 'missouri_fox_trotter', 120),
  ('breed', 'standardbred', 130),
  ('breed', 'warmblood', 140),
  ('breed', 'friesian', 150),
  ('breed', 'percheron', 160),
  ('breed', 'clydesdale', 170),
  ('breed', 'belgian', 180),
  ('breed', 'gypsy_vanner', 190),
  ('breed', 'andalusian', 200),
  ('breed', 'mule', 210),
  ('breed', 'donkey', 220),
  ('breed', 'miniature_horse', 230),
  ('breed', 'grade', 240)
on conflict (list, key) do nothing;
insert into horsegpt.word_labels (list, key, language, label, aliases) values
  ('species', 'horse', 'en', 'Horse', '{}'::text[]),
  ('species', 'horse', 'es', 'Caballo', array['equino']::text[]),
  ('species', 'donkey', 'en', 'Donkey', array['burro', 'mini donkey']::text[]),
  ('species', 'donkey', 'es', 'Burro', array['asno', 'burrito']::text[]),
  ('species', 'mule', 'en', 'Mule', array['molly', 'john mule']::text[]),
  ('species', 'mule', 'es', 'Mula', array['mulo', 'macho']::text[]),
  ('species', 'other', 'en', 'Other', '{}'::text[]),
  ('species', 'other', 'es', 'Otro', '{}'::text[]),
  ('sex', 'mare', 'en', 'Mare', '{}'::text[]),
  ('sex', 'mare', 'es', 'Yegua', '{}'::text[]),
  ('sex', 'stallion', 'en', 'Stallion', array['stud']::text[]),
  ('sex', 'stallion', 'es', 'Semental', array['padrillo', 'garañón', 'caballo entero']::text[]),
  ('sex', 'gelding', 'en', 'Gelding', '{}'::text[]),
  ('sex', 'gelding', 'es', 'Castrado', array['capón', 'caballo castrado']::text[]),
  ('sex', 'filly', 'en', 'Filly', '{}'::text[]),
  ('sex', 'filly', 'es', 'Potranca', array['potra']::text[]),
  ('sex', 'colt', 'en', 'Colt', '{}'::text[]),
  ('sex', 'colt', 'es', 'Potro', array['potrillo']::text[]),
  ('sex', 'unknown', 'en', 'Don''t know', array['not sure']::text[]),
  ('sex', 'unknown', 'es', 'No sé', array['no se sabe']::text[]),
  ('job', 'broodmare', 'en', 'Broodmare', array['brood mare']::text[]),
  ('job', 'broodmare', 'es', 'Yegua de cría', array['yegua madre']::text[]),
  ('job', 'stallion', 'en', 'Stallion', array['breeding stallion']::text[]),
  ('job', 'stallion', 'es', 'Semental', array['padrillo']::text[]),
  ('job', 'in_training', 'en', 'In training', '{}'::text[]),
  ('job', 'in_training', 'es', 'En entrenamiento', array['en doma']::text[]),
  ('job', 'competing', 'en', 'Competing', array['showing', 'racing']::text[]),
  ('job', 'competing', 'es', 'Compitiendo', array['en competencia']::text[]),
  ('job', 'young', 'en', 'Young horse', array['youngster', 'prospect']::text[]),
  ('job', 'young', 'es', 'Caballo joven', array['prospecto']::text[]),
  ('job', 'retired', 'en', 'Retired', '{}'::text[]),
  ('job', 'retired', 'es', 'Retirado', array['jubilado']::text[]),
  ('job', 'for_sale', 'en', 'For sale', '{}'::text[]),
  ('job', 'for_sale', 'es', 'En venta', array['se vende']::text[]),
  ('job', 'lesson', 'en', 'Lesson horse', '{}'::text[]),
  ('job', 'lesson', 'es', 'Caballo de clases', array['escuela']::text[]),
  ('job', 'ranch', 'en', 'Ranch horse', array['ranch work']::text[]),
  ('job', 'ranch', 'es', 'Caballo de rancho', array['de trabajo']::text[]),
  ('job', 'pleasure', 'en', 'Pleasure', array['trail', 'pleasure riding']::text[]),
  ('job', 'pleasure', 'es', 'De paseo', array['paseo']::text[]),
  ('job', 'other', 'en', 'Other', '{}'::text[]),
  ('job', 'other', 'es', 'Otro', '{}'::text[]),
  ('tie_role', 'owner', 'en', 'Owner', '{}'::text[]),
  ('tie_role', 'owner', 'es', 'Dueño', array['propietario', 'dueña']::text[]),
  ('tie_role', 'co_owner', 'en', 'Co-owner', array['partner']::text[]),
  ('tie_role', 'co_owner', 'es', 'Copropietario', array['socio']::text[]),
  ('tie_role', 'breeder', 'en', 'Breeder', '{}'::text[]),
  ('tie_role', 'breeder', 'es', 'Criador', array['criadero']::text[]),
  ('tie_role', 'rider', 'en', 'Rider', array['jockey']::text[]),
  ('tie_role', 'rider', 'es', 'Jinete', array['montador']::text[]),
  ('tie_role', 'trainer', 'en', 'Trainer', '{}'::text[]),
  ('tie_role', 'trainer', 'es', 'Entrenador', array['domador']::text[]),
  ('tie_role', 'lessee', 'en', 'Leasing it', array['lessee']::text[]),
  ('tie_role', 'lessee', 'es', 'Arrendatario', '{}'::text[]),
  ('tie_role', 'lessor', 'en', 'Leasing it out', array['lessor']::text[]),
  ('tie_role', 'lessor', 'es', 'Arrendador', '{}'::text[]),
  ('tie_role', 'nominator', 'en', 'Nominator', '{}'::text[]),
  ('tie_role', 'nominator', 'es', 'Nominador', '{}'::text[]),
  ('tie_role', 'stallion_manager', 'en', 'Stallion manager', '{}'::text[]),
  ('tie_role', 'stallion_manager', 'es', 'Encargado del semental', '{}'::text[]),
  ('tie_role', 'standing_location', 'en', 'Standing at', array['stands at']::text[]),
  ('tie_role', 'standing_location', 'es', 'Lugar de servicio', '{}'::text[]),
  ('tie_role', 'lives_at', 'en', 'Lives at', array['boarded at']::text[]),
  ('tie_role', 'lives_at', 'es', 'Vive en', array['pensión']::text[]),
  ('tie_role', 'media_manager', 'en', 'Media manager', '{}'::text[]),
  ('tie_role', 'media_manager', 'es', 'Encargado de medios', '{}'::text[]),
  ('tie_role', 'barn_manager', 'en', 'Barn manager', '{}'::text[]),
  ('tie_role', 'barn_manager', 'es', 'Encargado del establo', array['caballerango']::text[]),
  ('tie_role', 'agent', 'en', 'Agent', '{}'::text[]),
  ('tie_role', 'agent', 'es', 'Agente', '{}'::text[]),
  ('tie_role', 'vet', 'en', 'Vet', array['veterinarian']::text[]),
  ('tie_role', 'vet', 'es', 'Veterinario', array['vete']::text[]),
  ('tie_role', 'care', 'en', 'Care', array['groom']::text[]),
  ('tie_role', 'care', 'es', 'Cuidador', array['mozo']::text[]),
  ('tie_role', 'staff', 'en', 'Staff', '{}'::text[]),
  ('tie_role', 'staff', 'es', 'Personal', array['empleado']::text[]),
  ('tie_role', 'client', 'en', 'Client', '{}'::text[]),
  ('tie_role', 'client', 'es', 'Cliente', '{}'::text[]),
  ('tie_role', 'other', 'en', 'Other', '{}'::text[]),
  ('tie_role', 'other', 'es', 'Otro', '{}'::text[]),
  ('color', 'bay', 'en', 'Bay', '{}'::text[]),
  ('color', 'bay', 'es', 'Zaino', array['castaño', 'zaina', 'castaña']::text[]),
  ('color', 'chestnut', 'en', 'Chestnut', '{}'::text[]),
  ('color', 'chestnut', 'es', 'Alazán', array['alazan', 'alazana']::text[]),
  ('color', 'sorrel', 'en', 'Sorrel', '{}'::text[]),
  ('color', 'sorrel', 'es', 'Alazán tostado', array['alazán claro']::text[]),
  ('color', 'black', 'en', 'Black', '{}'::text[]),
  ('color', 'black', 'es', 'Negro', array['prieto', 'negra', 'prieta']::text[]),
  ('color', 'brown', 'en', 'Brown', '{}'::text[]),
  ('color', 'brown', 'es', 'Castaño oscuro', array['café']::text[]),
  ('color', 'gray', 'en', 'Gray', array['grey']::text[]),
  ('color', 'gray', 'es', 'Tordillo', array['tordo', 'tordilla', 'torda', 'rucio', 'rucia']::text[]),
  ('color', 'palomino', 'en', 'Palomino', '{}'::text[]),
  ('color', 'palomino', 'es', 'Palomino', array['palomina']::text[]),
  ('color', 'buckskin', 'en', 'Buckskin', '{}'::text[]),
  ('color', 'buckskin', 'es', 'Bayo', array['baya', 'bayo claro']::text[]),
  ('color', 'dun', 'en', 'Dun', '{}'::text[]),
  ('color', 'dun', 'es', 'Bayo lobuno', array['lobuno']::text[]),
  ('color', 'red_dun', 'en', 'Red dun', '{}'::text[]),
  ('color', 'red_dun', 'es', 'Bayo colorado', '{}'::text[]),
  ('color', 'grullo', 'en', 'Grullo', array['grulla']::text[]),
  ('color', 'grullo', 'es', 'Grullo', array['ratón']::text[]),
  ('color', 'red_roan', 'en', 'Red roan', '{}'::text[]),
  ('color', 'red_roan', 'es', 'Rosillo colorado', '{}'::text[]),
  ('color', 'blue_roan', 'en', 'Blue roan', '{}'::text[]),
  ('color', 'blue_roan', 'es', 'Moro', array['mora', 'rosillo moro']::text[]),
  ('color', 'bay_roan', 'en', 'Bay roan', '{}'::text[]),
  ('color', 'bay_roan', 'es', 'Rosillo zaino', '{}'::text[]),
  ('color', 'perlino', 'en', 'Perlino', '{}'::text[]),
  ('color', 'perlino', 'es', 'Perlino', '{}'::text[]),
  ('color', 'cremello', 'en', 'Cremello', '{}'::text[]),
  ('color', 'cremello', 'es', 'Cremello', '{}'::text[]),
  ('color', 'white', 'en', 'White', '{}'::text[]),
  ('color', 'white', 'es', 'Blanco', array['blanca']::text[]),
  ('color', 'pinto', 'en', 'Pinto', array['paint']::text[]),
  ('color', 'pinto', 'es', 'Pinto', array['pinta', 'overo', 'overa', 'tobiano', 'tobiana']::text[]),
  ('color', 'appaloosa', 'en', 'Appaloosa', array['leopard']::text[]),
  ('color', 'appaloosa', 'es', 'Apalusa', array['atigrado']::text[]),
  ('color', 'champagne', 'en', 'Champagne', '{}'::text[]),
  ('color', 'champagne', 'es', 'Champán', '{}'::text[]),
  ('breed', 'quarter_horse', 'en', 'Quarter Horse', array['qh', 'aqha', 'quarterhorse', 'quarter', 'american quarter horse']::text[]),
  ('breed', 'quarter_horse', 'es', 'Cuarto de Milla', array['cuarto de milla', 'qh', 'cuarto milla']::text[]),
  ('breed', 'paint_horse', 'en', 'Paint Horse', array['paint', 'apha', 'american paint horse']::text[]),
  ('breed', 'paint_horse', 'es', 'Paint', '{}'::text[]),
  ('breed', 'thoroughbred', 'en', 'Thoroughbred', array['tb', 'jockey club', 'throughbred', 'thorobred']::text[]),
  ('breed', 'thoroughbred', 'es', 'Pura Sangre Inglés', array['pura sangre', 'fina sangre', 'psi']::text[]),
  ('breed', 'appaloosa', 'en', 'Appaloosa', array['appy', 'aphc', 'appaloosa horse']::text[]),
  ('breed', 'appaloosa', 'es', 'Appaloosa', '{}'::text[]),
  ('breed', 'arabian', 'en', 'Arabian', array['arab', 'aha', 'arabian horse']::text[]),
  ('breed', 'arabian', 'es', 'Árabe', '{}'::text[]),
  ('breed', 'half_arabian', 'en', 'Half Arabian', array['half arab', 'half-arabian']::text[]),
  ('breed', 'half_arabian', 'es', 'Medio Árabe', '{}'::text[]),
  ('breed', 'morgan', 'en', 'Morgan', array['morgan horse']::text[]),
  ('breed', 'morgan', 'es', 'Morgan', '{}'::text[]),
  ('breed', 'mustang', 'en', 'Mustang', array['blm mustang', 'wild mustang']::text[]),
  ('breed', 'mustang', 'es', 'Mustang', '{}'::text[]),
  ('breed', 'palomino_horse', 'en', 'Palomino Horse', array['phba']::text[]),
  ('breed', 'palomino_horse', 'es', 'Palomino', '{}'::text[]),
  ('breed', 'buckskin', 'en', 'Buckskin', array['ibha', 'buckskin horse']::text[]),
  ('breed', 'buckskin', 'es', 'Bayo', '{}'::text[]),
  ('breed', 'pony_of_the_americas', 'en', 'Pony of the Americas', array['poa']::text[]),
  ('breed', 'pony_of_the_americas', 'es', 'Poni de las Américas', '{}'::text[]),
  ('breed', 'tennessee_walking_horse', 'en', 'Tennessee Walking Horse', array['twh', 'walker', 'tennessee walker']::text[]),
  ('breed', 'tennessee_walking_horse', 'es', 'Caminador de Tennessee', '{}'::text[]),
  ('breed', 'missouri_fox_trotter', 'en', 'Missouri Fox Trotter', array['fox trotter', 'foxtrotter', 'mfth']::text[]),
  ('breed', 'missouri_fox_trotter', 'es', 'Trotador de Missouri', '{}'::text[]),
  ('breed', 'standardbred', 'en', 'Standardbred', array['stb']::text[]),
  ('breed', 'standardbred', 'es', 'Standardbred', '{}'::text[]),
  ('breed', 'warmblood', 'en', 'Warmblood', array['wb']::text[]),
  ('breed', 'warmblood', 'es', 'Sangre caliente', '{}'::text[]),
  ('breed', 'friesian', 'en', 'Friesian', array['fresian']::text[]),
  ('breed', 'friesian', 'es', 'Frisón', '{}'::text[]),
  ('breed', 'percheron', 'en', 'Percheron', '{}'::text[]),
  ('breed', 'percheron', 'es', 'Percheron', '{}'::text[]),
  ('breed', 'clydesdale', 'en', 'Clydesdale', array['clyde']::text[]),
  ('breed', 'clydesdale', 'es', 'Clydesdale', '{}'::text[]),
  ('breed', 'belgian', 'en', 'Belgian', array['belgian draft']::text[]),
  ('breed', 'belgian', 'es', 'Belga', '{}'::text[]),
  ('breed', 'gypsy_vanner', 'en', 'Gypsy Vanner', array['gypsy', 'vanner', 'gypsy cob']::text[]),
  ('breed', 'gypsy_vanner', 'es', 'Gitano', '{}'::text[]),
  ('breed', 'andalusian', 'en', 'Andalusian', array['pure spanish horse']::text[]),
  ('breed', 'andalusian', 'es', 'Andaluz', array['pura raza española', 'pre']::text[]),
  ('breed', 'mule', 'en', 'Mule', array['molly mule', 'john mule']::text[]),
  ('breed', 'mule', 'es', 'Mula', '{}'::text[]),
  ('breed', 'donkey', 'en', 'Donkey', array['burro', 'mini donkey']::text[]),
  ('breed', 'donkey', 'es', 'Burro', '{}'::text[]),
  ('breed', 'miniature_horse', 'en', 'Miniature Horse', array['mini', 'miniature', 'amha', 'amhr', 'mini horse']::text[]),
  ('breed', 'miniature_horse', 'es', 'Caballo miniatura', '{}'::text[]),
  ('breed', 'grade', 'en', 'Grade', array['unregistered', 'grade horse']::text[]),
  ('breed', 'grade', 'es', 'Sin registro', array['criollo', 'sin papeles']::text[])
on conflict (list, key, language) do nothing;

-- Record kinds come from the record kinds list the records app keeps; English labels copied, Spanish added below.
insert into horsegpt.word_list (list, key, sort)
select 'record_kind', k.kind, row_number() over (order by k.kind)::int * 10 from horsegpt.care_record_kinds k
 where k.kind ~ '^[a-z0-9_]{1,40}$'
on conflict (list, key) do nothing;
insert into horsegpt.word_labels (list, key, language, label)
select 'record_kind', k.kind, 'en', left(btrim(k.name), 80) from horsegpt.care_record_kinds k
 where exists (select 1 from horsegpt.word_list w where w.list = 'record_kind' and w.key = k.kind)
on conflict (list, key, language) do nothing;
insert into horsegpt.word_labels (list, key, language, label)
select 'record_kind', v.key, 'es', v.label
  from (values ('allergy', 'Alergia o reacción'), ('blanket', 'Manta puesta o quitada'), ('bloodline_note', 'Nota de línea de sangre'),
    ('body_condition', 'Condición corporal'), ('breeding', 'Monta'), ('buyer_visit', 'Visita de comprador o prueba'), ('coggins', 'Prueba Coggins'),
    ('collection', 'Colecta de semen'), ('daily_care_note', 'Nota de cuidado diario'), ('dental', 'Revisión o limado dental'), ('deworm', 'Desparasitación'),
    ('digital_pulse', 'Pulso digital'), ('document', 'Documento'), ('entry', 'Inscripción'), ('farrier', 'Visita del herrador'),
    ('fecal_count', 'Conteo de huevos en heces'), ('feed_change', 'Cambio de alimento'), ('feed_note', 'Nota de alimento'), ('foal_check', 'Revisión del potrillo'),
    ('foaling', 'Parto'), ('foal_registration', 'Registro del potrillo'), ('foal_watch_sign', 'Señal de parto'), ('health_certificate', 'Certificado de salud'),
    ('heat_cycle', 'Celo'), ('hoof_photo', 'Foto del casco'), ('illness', 'Enfermedad'), ('injury', 'Lesión'), ('lameness_check', 'Revisión de cojera'),
    ('lesson_note', 'Nota de clase o cita'), ('lost_shoe', 'Herradura perdida'), ('measurement', 'Medida'), ('medication_dose', 'Dosis de medicamento'),
    ('microchip', 'Microchip'), ('owner_update', 'Novedad para el dueño'), ('photo', 'Foto o video'), ('pregnancy_check', 'Revisión de preñez'),
    ('pre_purchase_exam', 'Examen previo a la compra'), ('profile_note', 'Nota del perfil'), ('provider_note', 'Nota sobre un profesional'),
    ('result', 'Resultado'), ('saddle_fit', 'Foto de ajuste de montura'), ('sale_ad', 'Anuncio de venta'), ('semen_order', 'Pedido de semen'),
    ('semen_shipment', 'Envío de semen'), ('staff_note', 'Nota del personal'), ('stallion_booking', 'Reserva de semental'), ('stall_rest', 'Reposo en caballeriza'),
    ('supplement_change', 'Inicio o fin de suplemento'), ('therapy', 'Terapia'), ('training_note', 'Nota de entrenamiento'), ('trip_note', 'Nota de viaje'),
    ('turnout_note', 'Nota de potrero'), ('ultrasound', 'Ecografía'), ('vaccine', 'Vacuna'), ('vet_visit', 'Visita del veterinario'), ('weight', 'Peso'),
    ('xray', 'Radiografía o imagen')) as v(key, label)
 where exists (select 1 from horsegpt.word_list w where w.list = 'record_kind' and w.key = v.key)
on conflict (list, key, language) do nothing;
insert into horsegpt.word_labels (list, key, language, label)
select 'record_kind', w.key, 'es', 'Nota' from horsegpt.word_list w where w.list = 'record_kind' and w.key like 'note%'
on conflict (list, key, language) do nothing;

-- Spoken or typed words to a key: exact label or spelling in the member's language first, then any language.
-- Accents and case don't matter ("alazan" finds alazán). Horse names never go through this.
create function horsegpt.word_fold(p_text text) returns text
  language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(translate(lower(coalesce(p_text, '')), 'áéíóúüñàèìòùâêîôûç', 'aeiouunaeiouaeiouc'), '[^a-z0-9]+', ' ', 'g'));
$$;
alter function horsegpt.word_fold(text) owner to postgres;

create function horsegpt.word_match(p_list text, p_words text, p_language text default 'en') returns text
  language sql stable security definer set search_path = ''
as $$
  select l.key from horsegpt.word_labels l join horsegpt.word_list w on w.list = l.list and w.key = l.key and w.active
   where l.list = p_list
     and (horsegpt.word_fold(l.label) = horsegpt.word_fold(p_words)
          or exists (select 1 from unnest(l.aliases) a where horsegpt.word_fold(a) = horsegpt.word_fold(p_words))
          or horsegpt.word_fold(l.key) = horsegpt.word_fold(p_words))
   order by (l.language = p_language) desc, w.sort
   limit 1;
$$;
alter function horsegpt.word_match(text, text, text) owner to postgres;
revoke all on function horsegpt.word_match(text, text, text) from public;
grant execute on function horsegpt.word_match(text, text, text) to anon, authenticated, service_role;

-- Every list in one language for the screens (English label when a word has none in that language yet).
create function horsegpt.word_lists(p_language text default 'en') returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(x.list, x.words), '{}'::jsonb) from (
    select w.list, jsonb_agg(jsonb_build_object('key', w.key,
             'label', coalesce(mine.label, en.label, w.key),
             'aliases', coalesce(mine.aliases, '{}'::text[]) || coalesce(en.aliases, '{}'::text[]) || array[coalesce(en.label, w.key)])
           order by w.sort, w.key) as words
      from horsegpt.word_list w
      left join horsegpt.word_labels mine on mine.list = w.list and mine.key = w.key and mine.language = p_language
      left join horsegpt.word_labels en on en.list = w.list and en.key = w.key and en.language = 'en'
     where w.active
     group by w.list) x;
$$;
alter function horsegpt.word_lists(text) owner to postgres;
revoke all on function horsegpt.word_lists(text) from public;
grant execute on function horsegpt.word_lists(text) to anon, authenticated, service_role;

-- Admin: add or change a word and its label in one language (logged). New languages are just new rows.
create function horsegpt.word_save(p_list text, p_key text, p_language text, p_label text, p_aliases text[], p_active boolean default true)
  returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  insert into horsegpt.word_list (list, key, active) values (p_list, p_key, coalesce(p_active, true))
  on conflict (list, key) do update set active = excluded.active;
  insert into horsegpt.word_labels (list, key, language, label, aliases)
  values (p_list, p_key, p_language, btrim(p_label), coalesce(p_aliases, '{}'::text[]))
  on conflict (list, key, language) do update set label = excluded.label, aliases = excluded.aliases, updated_at = now();
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'my_horses.word', 'word', p_list || ':' || p_key,
          jsonb_build_object('language', p_language, 'label', p_label, 'aliases', p_aliases, 'active', p_active));
end $$;
alter function horsegpt.word_save(text, text, text, text, text[], boolean) owner to postgres;
revoke all on function horsegpt.word_save(text, text, text, text, text[], boolean) from public, anon;
grant execute on function horsegpt.word_save(text, text, text, text, text[], boolean) to authenticated, service_role;

-- The new check beside the old ones: species, sex and jobs must be keys on the list (same values the old checks
-- allow today, so nothing that saves now is refused).
create function horsegpt.animal_words_check() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if new.species is not null and not exists (select 1 from horsegpt.word_list w where w.list = 'species' and w.key = new.species) then
    raise exception 'HG_WORD: species % is not on the list', new.species using errcode = '23514';
  end if;
  if new.sex is not null and not exists (select 1 from horsegpt.word_list w where w.list = 'sex' and w.key = new.sex) then
    raise exception 'HG_WORD: sex % is not on the list', new.sex using errcode = '23514';
  end if;
  if new.jobs is not null and exists (select 1 from unnest(new.jobs) j where not exists (select 1 from horsegpt.word_list w where w.list = 'job' and w.key = j)) then
    raise exception 'HG_WORD: a job is not on the list' using errcode = '23514';
  end if;
  return new;
end $$;
alter function horsegpt.animal_words_check() owner to postgres;
create trigger animal_words_check before insert or update of species, sex, jobs on horsegpt.animals
  for each row execute function horsegpt.animal_words_check();
