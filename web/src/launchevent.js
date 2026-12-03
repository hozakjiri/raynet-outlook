/* global Office */
/*
 * Raynet pro Outlook – zalogování e-mailu při odeslání (událost OnMessageSend).
 *
 * Běží bez otevřeného panelu: v Outlooku na webu / novém Outlooku v commands.html,
 * v klasickém Outlooku pro Windows v samostatném JS prostředí (bez DOM) – proto
 * jen jednoduchý JavaScript bez novějších konstrukcí (?. ?? apod.).
 *
 * Kdy se loguje:
 *  1) uživatel u e-mailu v panelu zaškrtl „Zalogovat při odeslání“ (custom property raynetLog), nebo
 *  2) v Nastavení zapnul „Automaticky logovat odeslané e-maily známým zákazníkům“.
 * Odeslání se NIKDY neblokuje – při chybě se e-mail normálně odešle.
 */

// Adresa API: na webu stejný původ, v klasickém Outlooku (bez location) pevná adresa nasazení.
var RAYNET_API_FALLBACK = "https://raynet-outlook.netlify.app";
var SETTINGS_KEY = "raynet";
var TIMEOUT_MS = 20000;

function apiBase() {
  try {
    if (typeof location !== "undefined" && location.origin && location.origin.indexOf("https://") === 0) return location.origin;
  } catch (e) {
    /* klasický Outlook */
  }
  return RAYNET_API_FALLBACK;
}

function asyncGet(prop) {
  return new Promise(function (resolve) {
    if (!prop || typeof prop.getAsync !== "function") return resolve(prop);
    prop.getAsync(function (r) {
      resolve(r.status === Office.AsyncResultStatus.Succeeded ? r.value : null);
    });
  });
}

function bodyText(item) {
  return new Promise(function (resolve) {
    item.body.getAsync(Office.CoercionType.Text, function (r) {
      resolve(r.status === Office.AsyncResultStatus.Succeeded ? r.value || "" : "");
    });
  });
}

function customProps(item) {
  return new Promise(function (resolve) {
    item.loadCustomPropertiesAsync(function (r) {
      resolve(r.status === Office.AsyncResultStatus.Succeeded ? r.value : null);
    });
  });
}

function pad(n) {
  return (n < 10 ? "0" : "") + n;
}
function raynetNow() {
  var d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise(function (_, reject) {
      setTimeout(function () {
        reject(new Error("timeout"));
      }, ms);
    }),
  ]);
}

function logOnSend() {
  var settings = Office.context.roamingSettings.get(SETTINGS_KEY);
  if (!settings || !(settings.token || (settings.user && settings.key))) return Promise.resolve();
  var item = Office.context.mailbox.item;

  return customProps(item).then(function (props) {
    var explicit = null;
    if (props) {
      var raw = props.get("raynetLog");
      if (raw) {
        try {
          explicit = JSON.parse(raw);
        } catch (e) {
          explicit = null;
        }
      }
    }
    if (explicit && explicit.skip) return null; // už zalogováno ručně z panelu
    if (!explicit && !settings.autoLogSent) return null;

    return Promise.all([asyncGet(item.subject), bodyText(item), asyncGet(item.to), asyncGet(item.cc), asyncGet(item.bcc)]).then(
      function (v) {
        var me = String(Office.context.mailbox.userProfile.emailAddress || "").toLowerCase();
        var myDomain = me.split("@")[1];
        var all = [].concat(v[2] || [], v[3] || [], v[4] || []);
        var recipients = [];
        for (var i = 0; i < all.length; i++) {
          var email = String((all[i] && all[i].emailAddress) || "").toLowerCase();
          if (email && email !== me && email.split("@")[1] !== myDomain) recipients.push({ email: email, name: all[i].displayName || "" });
        }
        if (!explicit && !recipients.length) return null; // interní e-mail – nic

        var headers = { "Content-Type": "application/json" };
        if (settings.token) {
          headers["X-Raynet-Token"] = settings.token;
          if (settings.user) headers["X-Raynet-User"] = settings.user;
        } else {
          headers["X-Raynet-User"] = settings.user;
          headers["X-Raynet-Key"] = settings.key;
        }
        if (settings.instance) headers["X-Raynet-Instance"] = settings.instance;

        return withTimeout(
          fetch(apiBase() + "/api/sendlog", {
            method: "POST",
            headers: headers,
            body: JSON.stringify({
              recipients: recipients,
              explicit: explicit,
              auto: !!settings.autoLogSent,
              emailSubject: v[0] || "",
              emailBody: String(v[1] || "").slice(0, 10000),
              emailDate: raynetNow(),
            }),
          }),
          TIMEOUT_MS,
        );
      },
    );
  });
}

function onMessageSendHandler(event) {
  var done = false;
  function finish() {
    if (done) return;
    done = true;
    event.completed({ allowEvent: true }); // odeslání nikdy neblokovat
  }
  try {
    logOnSend().then(finish, finish);
  } catch (e) {
    finish();
  }
}

Office.onReady(function () {});
if (Office.actions && Office.actions.associate) {
  Office.actions.associate("onMessageSendHandler", onMessageSendHandler);
}
