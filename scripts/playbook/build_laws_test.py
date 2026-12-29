"""Each build law refuses what it should, keeps refusing it when somebody tries to get round it, and leaves old code be.
Usage: python3 scripts/playbook/build_laws_test.py"""

import unittest
from unittest import mock

import build_laws
import proof_check
from saas_test_base import Harness

PAGE = "web/src/features/pay/server.ts"
MIGRATION = "web/supabase/migrations/20270101000000_horsegpt_pay.sql"


class Laws(Harness):
    def found(self, path: str, text: str, save: bool = True) -> list[str]:
        if save:
            self.commit(path, text)
        else:
            (self.root / path).parent.mkdir(parents=True, exist_ok=True)
            (self.root / path).write_text(text)
        return [p for p in build_laws.problems("main") if p.startswith(f"{path}:")]

    def on_main(self, path: str, text: str) -> None:
        self.git("checkout", "-q", "main")
        self.commit(path, text)
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "--no-edit", "main")

    def each(self, path: str, texts: tuple[str, ...], expected: int) -> None:
        """Every text in a file of its own, all saved at once, so git runs once and not once for each."""
        folder, _, name = path.rpartition("/")
        files = {f"{folder}/{i}/{name}" if folder else f"{i}/{name}": text for i, text in enumerate(texts)}
        for file, text in files.items():
            (self.root / file).parent.mkdir(parents=True, exist_ok=True)
            (self.root / file).write_text(text)
        self.git("add", "-A")
        found = build_laws.problems("main")
        for file, text in files.items():
            with self.subTest(text=text):
                self.assertEqual(len([p for p in found if p.startswith(f"{file}:")]), expected)

    def refused(self, path: str, *texts: str) -> None:
        self.each(path, texts, 1)

    def allowed(self, path: str, *texts: str) -> None:
        self.each(path, texts, 0)

    # 1. no .md files

    def test_a_new_md_file_is_refused_anywhere(self) -> None:
        for path in ("PLAN.md", "web/src/core/ai/notes.md", ".cursor/rules/laws.mdc", "docs/a.mdx"):
            with self.subTest(path=path):
                self.assertEqual(len(self.found(path, "words")), 1)
        self.assertEqual(self.found("docs/plan.yaml", "a: 1"), [])

    def test_md_bypass_other_case_not_saved_or_renamed(self) -> None:
        self.assertEqual(len(self.found("docs/PLAN.Md", "words")), 1)
        self.assertEqual(len(self.found("docs/new.md", "words", save=False)), 1)
        self.git("mv", "a.txt", "a.md")
        self.assertEqual(len([p for p in build_laws.problems("main") if p.startswith("a.md:")]), 1)

    # 2. no outside company's package

    def test_a_new_import_outside_core_is_refused(self) -> None:
        self.refused(PAGE, 'import OpenAI from "openai";', 'import {\n  a,\n} from "@ai-sdk/openai";',
                     'import Stripe from "stripe";', 'import { put } from "@vercel/blob";',
                     'import "@aws-sdk/client-s3";', 'export * from "@anthropic-ai/sdk";',
                     'const s = require("stripe");')
        self.refused("web/supabase/functions/pay/index.ts", 'import Stripe from "npm:stripe@17";',
                     'import Stripe from "https://esm.sh/stripe@14?target=deno";')
        self.refused("web/supabase/functions/pay/index.ts", 'import O from "https://deno.land/x/openai@v4/mod.ts";',
                     'import S from "https://deno.land/x/stripe/mod.ts";', 'import S from "https://esm.sh/stable/stripe@14";',
                     'import S from "https://esm.sh/v135/stable/stripe@14";', 'import S from "https://esm.sh/gh/stripe/stripe-node";',
                     'import O from "https://cdn.jsdelivr.net/gh/someone/openai@4/a.js";',
                     'import O from "https://esm.sh/gh/openai/openai-node@v4";', 'import O from "https://esm.sh/jsr/@openai/openai";')
        self.allowed("web/supabase/functions/pay/index.ts", 'import { serve } from "https://deno.land/x/sift@0.6.0/mod.ts";',
                     'import z from "https://esm.sh/stable/zod@3";', 'import a from "https://esm.sh/gh/someone/tables";')
        self.refused("web/tests/unit/pay.test.mjs", 'import { generateText } from "ai";')
        self.refused("scripts/loads/pull.py", "import os, openai", "from google.cloud.storage import Client",
                     "from google import genai", "import boto3 as b", "from google import (\n    genai,\n)",
                     "from google.cloud import (  # the files (all)\n    bigquery,\n    storage as s,\n)",
                     "from google import(genai)", "from google import \\\n    genai",
                     "from google.cloud import (\n  storage")
        self.allowed("scripts/loads/pull.py",
                     "from google.cloud import (\n    bigquery,  # not storage\n)\nstorage = 1",
                     "from google import (\n    auth,\n)\n# genai")

    def test_core_and_ordinary_words_are_fine(self) -> None:
        self.allowed("web/src/core/payments/stripe.ts", 'import Stripe from "stripe";')
        self.allowed(PAGE, 'import { ask } from "@core/ai";', 'import { a } from "./stripe";', 'const v = "openai";',
                     'db.from("ai").select();', '// import Stripe from "stripe";', 'import z from "zod";',
                     'const m = await import("./chart");', "const m = await import(`./words/${lang}.json`);",
                     "const t = `${n} ${x ? `from ${y}` : `with ${z}`}`;")
        self.allowed("web/src/core-extra.py", "import os", "from together_again import x", "# import openai")
        self.assertEqual(len(self.found("web/src/core-extra/a.ts", 'import S from "stripe";')), 1)

    def test_import_bypass(self) -> None:
        self.refused(PAGE, "const s = await import(`stripe`);", 'const s = await import(/* x */ "stripe");',
                     'const s = await import("str" + name);', "const s = await import(`${a}pe`);",
                     'import S from "str\\x69pe";', 'import S from "../../../node_modules/stripe/esm/index.js";',
                     'const u = /[/*]/;\nimport S from "stripe";', 'import S from /* " */ "stripe";',
                     'import type S from "Stripe";')

    def test_import_bypass_another_name_or_a_moved_file(self) -> None:
        self.assertEqual(len(self.found("web/package.json", '{"dependencies": {"pay": "npm:stripe@17"}}')), 1)
        self.assertEqual(self.found("web/package.json", '{"dependencies": {"stripe": "17", "a": "npm:b@1"}}'), [])
        self.on_main("web/src/core/payments/client.ts", 'import S from "stripe";\n' + "const a = 1;\n" * 20)
        (self.root / PAGE).parent.mkdir(parents=True, exist_ok=True)
        self.git("mv", "web/src/core/payments/client.ts", PAGE)
        self.assertEqual(len(build_laws.problems("main")), 1)

    # 2, by web address

    def test_a_new_call_by_address_outside_core_is_refused(self) -> None:
        self.refused(PAGE, 'await fetch("https://api.stripe.com/v1/refunds");', "const u = `https://api.openai.com/v1/${x}`;",
                     'const h = "photos.s3.us-east-1.amazonaws.com";', 'await fetch("https://api.resend.com/emails");',
                     'await fetch("https://api.twilio.com/2010-04-01");', 'const o = "https://ollama.com/api/chat";')
        self.refused("scripts/loads/pull.py", 'URL = "https://api.anthropic.com/v1"')
        self.refused("scripts/send.sh", "curl https://api.sendgrid.com/v3/mail/send")
        self.refused(PAGE, 'import { Resend } from "resend";', 'import twilio from "twilio";')

    def test_addresses_that_are_fine(self) -> None:
        self.allowed(PAGE, "// see https://api.stripe.com/v1", 'const a = "https://stripe.com/privacy";',
                     'const a = 1; // GET https://api.resend.com/domains', 'const a = "https://myapi.stripe.com.example.org";')
        self.allowed("web/src/core/payments/a.ts", 'const a = "https://api.stripe.com/v1";')
        self.allowed("web/tests/unit/pay.test.mjs", 'assert.equal(url, "https://api.stripe.com/v1/refunds");')

    def test_address_bypass(self) -> None:
        self.refused(PAGE, 'const a = "https://api." + "stripe.com/v1";', 'const a = "https://API.Stripe.com/v1";',
                     'const a = "https://api\\x2estripe.com/v1";', 'const a = "//api.stripe.com/v1";',
                     'const u = /[/*]/;\nconst a = "https://api.stripe.com/v1";', 'const a = /* x */ "api.stripe.com";')

    def test_an_old_address_may_stay_but_not_grow(self) -> None:
        old = 'await fetch("https://api.stripe.com/v1/a");\n'
        self.on_main(PAGE, old)
        self.assertEqual(self.found(PAGE, "const moved = 1;\n" + old.replace("/a", "/b")), [])
        self.assertEqual(len(self.found(PAGE, old + old)), 1)
        self.assertEqual(len(self.found(PAGE.replace("server", "other"), old)), 1)

    def test_every_call_on_one_line_counts(self) -> None:
        call = 'await fetch("https://api.stripe.com/v1/a"); '
        self.on_main(PAGE, call + "\n")
        self.on_main("scripts/send.sh", "curl https://api.resend.com/a\n")
        self.assertEqual(len(self.found(PAGE, call + call + "\n")), 1)
        self.assertEqual(len(self.found(PAGE, f"{call}{call}{call}// {call}\n")), 2)
        self.assertEqual(self.found(PAGE, f"{call}// https://api.stripe.com/v1\n"), [])
        two = "curl https://api.resend.com/a https://api.resend.com/b\n"
        self.assertEqual(len(self.found("scripts/send.sh", two)), 1)
        self.assertEqual(len(self.found("web/src/two.ts", 'const a = [import("stripe"), import("stripe")];')), 2)
        # one is seen only without the notes, the other only with them
        self.assertEqual(len(self.found(PAGE, f"const u = /[/*]/; {call}/* // */ {call}\n")), 1)
        split = 'const a = "https://api\\x2estripe.com", b = "https://api." + "stripe.com";'
        self.assertEqual(len(self.found(PAGE, split)), 1)

    # 2, an adapter outside core

    def test_a_new_adapter_outside_core_is_refused(self) -> None:
        self.refused(PAGE, "export type PaymentProvider = { name: string };", "interface StorageAdapter {\n  a: 1;\n}",
                     "export abstract class EmailGateway {}", "class Bills implements PaymentProvider {}",
                     "export const cards: PaymentProvider = {\n  name: 'x',\n};", "const fileAdapter = { save() {} };",
                     "export function payments(): PaymentProvider {\n  return a;\n}",
                     "export const send = (): core.TextProvider => ({ a });", "function makeUploadDriver(a: string) {}",
                     "const pushTransport = (a: string) => send(a);", "const b = { a } satisfies NotificationProvider;",
                     "export type AlertProvider = NotificationProvider<A, B>;", "export type Notifier = { a: 1 };",
                     "const mailer: Mailer<{ a: 1 }>= null;\nexport class SmsMailer {}",
                     "const u = /[/*]/;\nexport type PaymentProvider = { a: 1 };")
        self.refused("web/supabase/functions/pay/index.ts", "export type CheckoutGateway = { a: 1 };")
        self.refused("scripts/pay.py", "class PaymentGateway:\n    pass", "class Bills(core.StorageAdapter):\n    pass")

    def test_reading_a_companys_secret_key_outside_core_is_refused(self) -> None:
        self.refused(PAGE, "const k = process.env.STRIPE_SECRET_KEY;", 'const k = process.env["RESEND_API_KEY"];',
                     "const { AWS_SECRET_ACCESS_KEY } = process.env;", 'const k = Deno.env.get("TWILIO_AUTH_TOKEN");',
                     "const { STRIPE_SECRET_KEY: key } = process.env;",
                     'const k = process.env["STRIPE_" + "SECRET_KEY"];',
                     "const k = process.env.BLOB_READ_WRITE_TOKEN;", "const k = process.env.STRIPE_CONNECT_SECRET_KEY;")
        self.refused("scripts/pay.py", 'key = os.environ["STRIPE_SECRET_KEY"]')

    def test_using_an_adapter_is_fine(self) -> None:
        self.allowed("web/src/core/payments/a.ts",
                     "export type PaymentProvider = { a: 1 };\nconst k = process.env.STRIPE_SECRET_KEY;")
        self.allowed("web/tests/unit/fixtures/a.mjs", "export const paymentProvider = { a: 1 };")
        self.allowed(PAGE, 'import type { PaymentProvider } from "@core/payments";',
                     "const paymentProvider = payments();",
                     "async function pay(p: PaymentProvider): Promise<void> {}",
                     "const p: PaymentProvider = payments();",
                     "export type PaymentProviderName = string;", "export type SignInProvider = { a: 1 };",
                     "// export type PaymentProvider = { a: 1 };", "/*\n * const a: PaymentProvider = { }\n */",
                     'export { type EmailProvider } from "@core/notify";',
                     "const key = process.env.STRIPE_PUBLISHABLE_KEY;",
                     "const s = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;",
                     'throw new Error("STRIPE_SECRET_KEY is not set");',
                     "// needs process.env.STRIPE_SECRET_KEY", "const n = process.env.PAYMENT_PROVIDER;")
        self.allowed("web/src/features/pay/bell.tsx", "export function NotificationProvider({ children }: Props) {}",
                     "export const AlertProvider = ({ children }: Props) => children;")
        self.allowed("scripts/pay.py", '"""class or object, like class PaymentGateway"""', "gateway = PaymentGateway()",
                     '# os.environ["STRIPE_SECRET_KEY"]')

    def test_an_old_adapter_may_stay_but_not_grow(self) -> None:
        old = "export type PaymentProvider = { a: 1 };\nconst k = process.env.STRIPE_SECRET_KEY;\n"
        self.on_main(PAGE, old)
        self.assertEqual(self.found(PAGE, "// moved down\n" + old), [])
        self.assertEqual(len(self.found(PAGE, old + "const again = process.env.STRIPE_SECRET_KEY;\n")), 1)
        self.assertEqual(len(self.found(PAGE, old + "export const second: PaymentProvider = { a: 1 };\n")), 1)
        self.assertEqual(len(self.found(PAGE.replace("server", "other"), old)), 2)

    # 3. no drops

    def test_a_new_drop_is_refused(self) -> None:
        self.refused(MIGRATION, "drop function if exists horsegpt.a(uuid);", "DROP TABLE horsegpt.a;",
                     "drop routine horsegpt.a;", "do $$ begin execute 'drop table horsegpt.a'; end $$;")
        self.refused("web/supabase/yalls-backend/20270101_a.sql", "drop table a;")

    def test_undo_files_and_notes_may_say_drop(self) -> None:
        name = MIGRATION.rsplit("/", 1)[1]
        self.allowed(f"web/supabase/undo/UNDO_{name}", "drop table horsegpt.a;")
        self.allowed("web/supabase/yalls-backend/UNDO_20270101_a.sql", "drop function a();")
        self.allowed(MIGRATION, "-- undo: drop table a;\nselect 1;", "alter table a alter column b drop default;",
                     "create function a() returns int language sql as $$ select 1 /* drop table a */ $$;",
                     "drop policy a on b;")

    def test_drop_bypass(self) -> None:
        self.refused(MIGRATION, "drop /* x */ table horsegpt.a;", "drop -- x\n table horsegpt.a;",
                     "select '--'; drop table horsegpt.a;", "select $$ -- $$; drop table horsegpt.a;")
        self.refused("web/supabase/migrations/UNDO_20270101000000_a.sql", "drop table horsegpt.a;")
        undo = "web/supabase/undo/UNDO_20260101000000_a.sql"
        self.on_main(undo, "drop table horsegpt.a;\n" + "select 1;\n" * 20)
        moved = "web/supabase/migrations/20270101000009_a.sql"
        self.git("mv", undo, moved)
        self.assertEqual(len([p for p in build_laws.problems("main") if p.startswith(moved)]), 1)

    def test_an_old_database_file_with_a_new_number_would_run_again(self) -> None:
        self.on_main(MIGRATION, "drop table horsegpt.a;\n" + "select 1;\n" * 20)
        self.git("mv", MIGRATION, MIGRATION.replace("20270101", "20270202"))
        self.assertEqual(len(build_laws.problems("main")), 1)

    # what was there before

    def test_old_cases_do_not_block_but_a_second_one_does(self) -> None:
        self.on_main(PAGE, 'import S from "stripe";\n')
        self.on_main(MIGRATION, "drop table horsegpt.a;\n")
        self.assertEqual(self.found(PAGE, '// moved down\nimport S from "stripe";\nconst a = 1;\n'), [])
        self.assertEqual(self.found(MIGRATION, "drop table horsegpt.a;\nselect 1;\n"), [])
        self.assertEqual(len(self.found(PAGE, 'import S from "stripe";\nimport O from "openai";\n')), 1)
        self.assertEqual(len(self.found(MIGRATION, "drop table horsegpt.a;\ndrop table horsegpt.b;\n")), 1)

    def test_an_unknown_base_stops_instead_of_passing(self) -> None:
        with self.assertRaises(SystemExit):
            build_laws.problems("nowhere")

    def test_the_gate_and_preflight_run_this_check(self) -> None:
        with mock.patch.object(proof_check, "ROOT", build_laws.Path(build_laws.__file__).resolve().parents[2]):
            gate = (proof_check.ROOT / ".github/workflows/gate.yml").read_text()
            self.assertIn('PLAYBOOK_ROOT="$PWD" python3 "$judge" --base "origin/$BASE"\n', gate)
            self.assertIn('judge="$RUNNER_TEMP/base/scripts/playbook/build_laws.py"', gate)
            self.assertIn('"build_laws.py"), "--base", base]', (proof_check.ROOT / "scripts/preflight.py").read_text())


if __name__ == "__main__":
    unittest.main()
