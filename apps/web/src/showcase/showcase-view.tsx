import type { ReactNode } from "react";
import type { Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import { Checkbox } from "../pieces/checkbox.tsx";
import { Sheet } from "../pieces/sheet.tsx";
import { TextField } from "../pieces/text-field.tsx";

// Every piece in every state, each named in words, for the owner to look at
// on a phone. The checkboxes sit in a GET form, so sending it shows in the
// address which ones the browser sent.
export function ShowcaseView({ messages }: { messages: Messages }) {
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <h1>{messages.showcaseHeading}</h1>
        <p className="text-body text-text-muted">{messages.showcaseIntro}</p>
      </div>

      <Section title={messages.showcaseButtons}>
        <State name={messages.showcaseMain}>
          <Button kind="main" type="button">
            {messages.showcaseContinue}
          </Button>
        </State>
        <State name={messages.showcaseMainWorking}>
          {/* Wide, as every main button that waits on the server is: its
              working words keep the button's width, and need the room. */}
          <Button kind="main" type="button" wide busy={messages.showcaseWorking}>
            {messages.showcaseContinue}
          </Button>
        </State>
        <State name={messages.showcaseInBar}>
          {/* As the form's save bar holds it, though not fixed here: 48 px
              tall, filling what the text action beside it leaves. */}
          <div className="flex h-bar items-center gap-1 rounded-control bg-surface-raised p-1 shadow-float">
            <Button kind="text" type="button">
              {messages.showcaseBack}
            </Button>
            <Button kind="main" type="button" size="bar">
              {messages.showcaseContinue}
            </Button>
          </div>
        </State>
        <State name={messages.showcaseMainWaiting}>
          <Button kind="main" type="button" waiting>
            {messages.showcaseContinue}
          </Button>
        </State>
        <State name={messages.showcaseMainDisabled}>
          <Button kind="main" type="button" disabled>
            {messages.showcaseContinue}
          </Button>
        </State>
        <State name={messages.showcaseSecondary}>
          <Button kind="secondary" type="button">
            {messages.showcaseBack}
          </Button>
        </State>
        <State name={messages.showcaseSecondaryDisabled}>
          <Button kind="secondary" type="button" disabled>
            {messages.showcaseBack}
          </Button>
        </State>
        <State name={messages.showcaseDanger}>
          <Button kind="danger" type="button">
            {messages.showcaseDelete}
          </Button>
        </State>
        <State name={messages.showcaseDangerLink}>
          <Button kind="danger" href="#">
            {messages.showcaseDelete}
          </Button>
        </State>
        <State name={messages.showcaseDangerText}>
          <Button kind="danger-text" href="#">
            {messages.showcaseDelete}
          </Button>
        </State>
        <State name={messages.showcaseSheet}>
          <Sheet
            trigger={{ href: "#", text: messages.showcaseDelete, kind: "danger-text" }}
            label={messages.showcaseSheet}
          >
            <p className="text-center text-body">{messages.showcaseCardBody}</p>
          </Sheet>
        </State>
        <State name={messages.showcaseSheetShows}>
          <Sheet
            trigger={{ href: "#", text: messages.showcaseIngredients, kind: "text" }}
            label={messages.showcaseIngredients}
          >
            <p className="text-center text-body">{messages.showcaseCardBody}</p>
          </Sheet>
        </State>
        <State name={messages.showcaseText}>
          <Button kind="text" type="button">
            {messages.showcaseBack}
          </Button>
        </State>
        <State name={messages.showcaseTextDisabled}>
          <Button kind="text" type="button" disabled>
            {messages.showcaseBack}
          </Button>
        </State>
      </Section>

      <Section title={messages.showcaseTextFields}>
        <State name={messages.showcaseWithHint}>
          <TextField
            label={messages.showcaseEmail}
            name="email"
            type="email"
            autoComplete="email"
            hint={messages.showcaseEmailHint}
          />
        </State>
        <State name={messages.showcasePlain}>
          <TextField
            label={messages.showcaseCode}
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
          />
        </State>
        <State name={messages.showcaseFloated}>
          <TextField
            label={messages.showcaseEmail}
            name="email-floated"
            type="email"
            defaultValue="name@example.com"
          />
        </State>
        <State name={messages.showcaseWithError}>
          <TextField
            label={messages.showcaseEmail}
            name="email-with-error"
            type="email"
            defaultValue="name@"
            hint={messages.showcaseEmailHint}
            error={messages.showcaseEmailError}
          />
        </State>
        <State name={messages.showcaseDisabled}>
          <TextField label={messages.showcaseCode} name="code-disabled" type="text" disabled />
        </State>
        <State name={messages.showcaseShortCode}>
          <TextField
            label={messages.showcaseCode}
            name="code-short"
            type="text"
            inputMode="numeric"
            defaultValue="123456"
            shortCode
          />
        </State>
        <State name={messages.showcaseReadOnly}>
          <TextField
            label={messages.showcaseEmail}
            name="email-read-only"
            type="email"
            defaultValue="name@example.com"
            readOnly
          />
        </State>
        <State name={messages.showcaseWithSuffix}>
          <TextField
            label={messages.recipeFormTime}
            name="time"
            type="text"
            inputMode="numeric"
            suffix={messages.recipeFormTimeUnit}
            defaultValue="45"
          />
        </State>
        <State name={messages.showcaseLongLabel}>
          <div className="w-40">
            <TextField label={messages.signInRemember} name="long-label" type="text" />
          </div>
        </State>
        <State name={messages.showcaseOnCard}>
          {/* Its floated label cuts the border with the card's colour. */}
          <div className="w-full">
            <Card>
              <TextField
                label={messages.showcaseEmail}
                name="email-on-card"
                type="email"
                defaultValue="name@example.com"
                raised
              />
            </Card>
          </div>
        </State>
        <State name={messages.showcaseInRow}>
          {/* As in the recipe form: two lines, each field named by its label
              and the row's legend. */}
          <fieldset className="flex w-full items-start gap-2">
            <legend id="showcase-row" className="sr-only">
              {`${messages.recipeFormIngredient} 1`}
            </legend>
            <div className="w-14 shrink-0">
              <TextField
                label={messages.recipeFormOrder}
                row={{ legend: "showcase-row" }}
                name="order"
                type="text"
                inputMode="numeric"
                defaultValue="1"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              <div className="flex gap-2">
                <div className="w-25 shrink-0">
                  <TextField
                    label={messages.recipeFormQuantity}
                    row={{ legend: "showcase-row" }}
                    name="quantity"
                    type="text"
                    defaultValue="250"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <TextField
                    label={messages.recipeFormUnit}
                    row={{ legend: "showcase-row" }}
                    name="unit"
                    type="text"
                  />
                </div>
              </div>
              <TextField
                label={messages.recipeFormIngredient}
                row={{ legend: "showcase-row" }}
                name="ingredient"
                type="text"
              />
            </div>
          </fieldset>
        </State>
      </Section>

      <Section title={messages.showcaseCheckboxes}>
        <form method="get" className="flex flex-col items-start gap-4">
          <p className="text-small text-text-muted">{messages.showcaseFormNote}</p>
          <State name={messages.showcaseUnticked}>
            <Checkbox label={messages.showcaseRemember} name="remember" value="yes" />
          </State>
          <State name={messages.showcaseTicked}>
            <Checkbox label={messages.showcaseRemember} name="ticked" value="yes" defaultChecked />
          </State>
          <State name={messages.showcaseDisabled}>
            <Checkbox label={messages.showcaseRemember} name="disabled" value="yes" disabled />
          </State>
          <State name={messages.showcaseBoldLabel}>
            <Checkbox
              label={
                <>
                  <strong>4</strong> {messages.showcaseEggs}
                </>
              }
              name="eggs"
              value="yes"
            />
          </State>
          <Button kind="main" type="submit">
            {messages.showcaseSend}
          </Button>
        </form>
      </Section>

      <Section title={messages.showcaseCards}>
        <Card>
          <p className="text-body">{messages.showcaseCardBody}</p>
        </Card>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function State({ name, children }: { name: string; children: ReactNode }) {
  return (
    // 16 px under the state's name: a floated label rises above its field.
    <div className="flex flex-col items-start gap-4">
      <p className="text-small text-text-muted">{name}</p>
      {children}
    </div>
  );
}
