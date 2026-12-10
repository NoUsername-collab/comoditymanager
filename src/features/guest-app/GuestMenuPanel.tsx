import Image from "next/image";
import { getTranslations } from "next-intl/server";
import type { GuestMenuSection } from "@/domain/menu/guest-view";
import { isOptimizablePublicImageUrl } from "@/domain/public-site/media";
import { GuestDishAdd, GuestMenuOrdering } from "@/features/guest-app/GuestMenuOrdering";

/**
 * Ordering, when the property offers it: open while the guest is in, else a
 * word on when it opens (after check-in) or that the stay is over.
 */
export type GuestMenuOrderingProps = {
  accessCode: string;
  currency: string;
  state: "open" | "notYet" | "ended";
};

/**
 * The property's menu for its guests: a jump list of categories, then each
 * with its hours and dishes (photo, price, marks, allergens). A dish not
 * available today stays, marked, so a guest knows to ask another day.
 */
export async function GuestMenuPanel({
  menu,
  ordering,
}: {
  menu: GuestMenuSection[];
  ordering?: GuestMenuOrderingProps;
}) {
  const t = await getTranslations("guestApp.menu");
  const tOrder = await getTranslations("guestApp.order");
  const canOrder = ordering?.state === "open";

  const panel = (
    <div className="guest-menu">
      {ordering ? (
        <p className="guest-menu__ordering" data-state={ordering.state}>
          {tOrder(`intro.${ordering.state}`)}
        </p>
      ) : null}
      {menu.length > 1 ? (
        <nav className="guest-menu__jump" aria-label={t("jump")}>
          {menu.map((section) => (
            <a key={section.id} href={`#menu-${section.id}`} className="guest-menu__jump-link">
              {section.name}
            </a>
          ))}
        </nav>
      ) : null}

      {menu.map((section) => (
        <section
          key={section.id}
          id={`menu-${section.id}`}
          className="guest-menu__section"
          aria-labelledby={`menu-${section.id}-title`}
        >
          <header className="guest-menu__head">
            <h2 id={`menu-${section.id}-title`} className="guest-menu__title">
              {section.name}
            </h2>
            {section.hours ? (
              <p className="guest-menu__hours">{t("served", { hours: section.hours })}</p>
            ) : null}
          </header>
          {section.note ? <p className="guest-menu__note">{section.note}</p> : null}

          <ul className="guest-menu__dishes">
            {section.dishes.map((dish) => (
              <li
                key={dish.id}
                className="guest-menu__dish"
                data-unavailable={dish.available ? undefined : "1"}
              >
                <div className="guest-menu__dish-text">
                  <div className="guest-menu__dish-top">
                    <h3 className="guest-menu__dish-name">{dish.name}</h3>
                    <span className="guest-menu__price">{dish.price ?? t("included")}</span>
                  </div>
                  {canOrder && dish.orderable ? (
                    <div className="guest-menu__order">
                      <GuestDishAdd dishId={dish.id} name={dish.name} />
                    </div>
                  ) : null}
                  {dish.description ? <p className="guest-menu__desc">{dish.description}</p> : null}
                  {!dish.available || dish.tags.length > 0 ? (
                    <ul className="guest-menu__tags">
                      {!dish.available ? (
                        <li className="guest-menu__tag" data-tone="warn">
                          {t("unavailable")}
                        </li>
                      ) : null}
                      {dish.tags.map((tag) => (
                        <li key={tag} className="guest-menu__tag">
                          {t(`tag.${tag}`)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {dish.allergens.length > 0 ? (
                    <p className="guest-menu__allergens">
                      {t("allergens", {
                        list: dish.allergens.map((a) => t(`allergen.${a}`)).join(", "),
                      })}
                    </p>
                  ) : null}
                </div>
                {dish.photo ? (
                  <div className="guest-menu__photo">
                    <Image
                      src={dish.photo.url}
                      alt=""
                      fill
                      sizes="96px"
                      loading="lazy"
                      style={{ objectFit: "cover", objectPosition: dish.photo.position }}
                      unoptimized={!isOptimizablePublicImageUrl(dish.photo.url)}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="guest-menu__footer">{t("askAllergies")}</p>
    </div>
  );

  if (!canOrder || !ordering) return panel;
  const dishes = menu.flatMap((section) =>
    section.dishes
      .filter((dish) => dish.orderable && dish.priceMinor != null)
      .map((dish) => ({ id: dish.id, name: dish.name, priceMinor: dish.priceMinor! })),
  );
  return (
    <GuestMenuOrdering
      accessCode={ordering.accessCode}
      currency={ordering.currency}
      dishes={dishes}
    >
      {panel}
    </GuestMenuOrdering>
  );
}
