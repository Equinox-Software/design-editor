# Texts and translations

`Library` > `Texts` lists every text of the design with its key and its text in each
language, and reads and writes the message files of React and Java/Tabris apps.

## Languages

Say which language the design is written in, then add the others by name or code (`de`,
`de_AT`). Each language shows how much of it is translated. `▶` previews the design in that
language; the preview has a language picker as well.

Type a translation into its field. `Only what is missing` hides what is done, and the
[checks](design-editor.md) list missing texts and translations that do not fit their box.

## Keys

A text without a key gets one from its screen and layer, such as `LoginPage_forgotPassword`.
It can be changed in the table and works in both kinds of apps, also as a Java field. Layers with
the same key and text share one row. Texts without letters, such as prices, are left out.

## Message files

| App                      | Files                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| **React** (react-intl)   | `messages.json` in English, `messages_de.json` and so on                                 |
| **Tabris** (Eclipse NLS) | `messages.properties` in German, `messages_en.properties` and so on, and `Messages.java` |

`Download` packs all languages into one ZIP. Which language goes into the file without a
language in its name can be chosen, and for Tabris the Java package too.

Write placeholders as `{name}`. They stay as they are for React and become `%1$s` for
`String.format` in the bundles. Special characters in bundles are written as `\u00E4`.

`Import files…` takes over the files of the app. The file in the language of the design
also brings the keys the app already uses for the same texts, so import it together with the others.

## From the command line

```sh
bun run slate convert design.slate --to react --out src/i18n
bun run slate convert design.slate --to tabris --package app.language --out messages
bun run slate convert design.slate --to messages-json --language de
```

Agents use the MCP tool `i18n_export` with `format` and `language`.

## In the file

```
language de
translations en {
  "LoginPage_title" "Sign in"
}

frame "Login page" 0 0 375 640 {
  text "Title" 20 20 200 30 {
    text "Anmelden"
    key "LoginPage_title"
  }
}
```

The code is in `src/core/texts/translations.ts`, `src/features/translations/translations-view.ts` and `src/core/format/i18n.ts`.
