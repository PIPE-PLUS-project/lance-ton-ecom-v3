import type { LoaderFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>Lance ton E-com - Installation automatique</h1>
        <p className={styles.text}>
          La solution complète pour créer votre boutique Shopify en quelques minutes
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Domaine de la boutique</span>
              <input className={styles.input} type="text" name="shop" />
              <span>ex: ma-boutique.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              Se connecter
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Installation complète</strong>. Import de produits, création de collections et pages en un clic
          </li>
          <li>
            <strong>9 niches disponibles</strong>. Beauté, Bébé, Fitness, Gaming, Mobilier, Animaux et plus
          </li>
          <li>
            <strong>Tracking intégré</strong>. Suivez vos installations et performances en temps réel
          </li>
        </ul>
      </div>
    </div>
  );
}