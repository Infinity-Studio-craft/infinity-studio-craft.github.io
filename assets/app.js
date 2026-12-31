// 路由表与启动。

import { boot, render, route } from './core.js';
import { home, productPage, docsPage, archivePage, versionsPage, releasePage, downloadPage, thankPage, subscribePage, payPage, subscribeFinishPage, signoutPage } from './views/public.js';
import { authEntry } from './views/auth.js';
import { accountHome, myData, myDataEdit, settings, closeAccount, mySpace, projectList, projectNew, projectDetail, mySpaceSettings, suspendAccount, paintAccountSwitch, rememberAccount } from './views/account.js';
import { pageSettings } from './views/appearance.js';
import { mailApp, mailSettings, outlookCallback } from './views/mail.js';
import { studioApp } from './views/studio.js';
import { aiHome, aiModels, aiPlatform, aiConsole, aiDocs, v1Docs, anthropicDocs } from './views/ai.js';
import { arcHome, arcDocs, arcSubscribe, arcPay, arcFinish, arcConsole, arcConsoleDocs } from './views/arc.js';
import { chatView } from './views/chat.js';
import { servicesView } from './views/services.js';
import { socialHome } from './views/social.js';
import { videoHome, videoPage, videoPlayer, videoAuthor, videoLive, videoCollections, videoHistory, videoWatchLater, videoFavorites, videoChannels } from './views/video.js';
import { videoRanking, videoSearch } from './views/video-more.js';
import { oauthConsent, oauthDemo } from './views/oauthapp.js';
import { installContextMenu } from './contextmenu.js';
import { installCommandPalette } from './palette.js';

function registerProduct(slug) {
  route(`/${slug}`, productPage(slug));
  route(`/${slug}/docs`, docsPage(slug));
  route(`/${slug}/archive`, archivePage(slug));
  route(`/${slug}/versions`, versionsPage(slug));
  route(`/${slug}/versions/release`, releasePage(slug));
  route(`/${slug}/download`, downloadPage(slug));
  route(`/${slug}/download/thank`, thankPage(slug));
}

function registerSubscription(product) {
  route(`/${product}/subscribe`, subscribePage(product));
  route(`/${product}/subscribe/pay`, payPage(product));
  route(`/${product}/subscribe/finish`, subscribeFinishPage(product));
}

function registerAuth() {
  const flows = {
    infinity: { login: '/login', signup: '/signup' },
    mail: { login: '/mail/login', signup: '/mail/signup' },
    studio: { login: '/studio/login', signup: '/studio/signup' },
    infinityos: { login: '/infinityos/login', signup: '/infinityos/signup' },
    ai: { login: '/ai/login', signup: '/ai/signup' },
    platform: { login: '/ai/platform/login', signup: '/ai/platform/signup' },
    arc: { login: '/arc/login', signup: '/arc/signup' },
    arcconsole: { login: '/arc/console/login', signup: '/arc/console/signup' },
  };
  for (const config of Object.values(flows)) {
    for (const base of [config.login, config.signup]) {
      route(base, authEntry);
      route(`${base}/:sub`, authEntry);
      route(`${base}/:sub/:leaf`, authEntry);
    }
  }
}

export function registerRoutes() {
  route('/', home);
  route('/signout', signoutPage);

  registerProduct('studio');
  registerProduct('infinityos');
  registerSubscription('studio');
  registerSubscription('mail');
  registerSubscription('ai');

  route('/mail', mailApp);
  route('/mail/settings', mailSettings);
  route('/outlook/callback', outlookCallback);

  route('/studio/app', studioApp);
  route('/studio/app/:module', studioApp);

  route('/ai', aiHome);
  route('/ai/models', aiModels);
  route('/services', servicesView);
  route('/social', socialHome);
  route('/social/', socialHome);
  route('/infinityvideo', videoHome);
  route('/infinityvideo/', videoHome);
  route('/infinityvideo/video/player/:id', videoPlayer);
  route('/infinityvideo/live', videoLive);
  route('/infinityvideo/collections', videoCollections);
  route('/infinityvideo/ranking', videoRanking);
  route('/infinityvideo/search', videoSearch);
  route('/infinityvideo/history', videoHistory);
  route('/infinityvideo/watchlater', videoWatchLater);
  route('/infinityvideo/favorites', videoFavorites);
  route('/infinityvideo/channel', videoChannels);
  route('/infinityvideo/author/:id', videoAuthor);
  route('/infinityvideo/video/:id', videoPage);
  route('/services/:tab', servicesView);
  route('/ai/chat', chatView);
  route('/ai/platform', aiPlatform);
  route('/ai/platform/console', aiConsole);
  route('/ai/platform/console/:tab', aiConsole);
  route('/ai/platform/docs', aiDocs);
  route('/ai/docs', aiDocs);
  route('/v1', v1Docs);
  route('/anthropic', anthropicDocs);
  route('/ai/v1', v1Docs);
  route('/ai/anthropic', anthropicDocs);

  route('/arc', arcHome);
  route('/arc/docs', arcDocs);
  route('/arc/subscribe', arcSubscribe);
  route('/arc/subscribe/pay', arcPay);
  route('/arc/subscribe/finish', arcFinish);
  route('/arc/console', arcConsole);
  route('/arc/console/docs', arcConsoleDocs);

  route('/oauth/authorize', oauthConsent);
  route('/oauth/demo', oauthDemo);

  route('/account', accountHome);
  route('/account/mydata', myData);
  route('/account/mydata/edit', myDataEdit);
  route('/account/settings', settings);
  route('/account/settings/page', pageSettings);
  route('/account/suspend', suspendAccount);
  route('/account/close', closeAccount);
  route('/account/close/:sub', closeAccount);
  route('/account/close/:sub/:leaf', closeAccount);
  route('/account/myspace', mySpace);
  route('/account/myspace/settings', mySpaceSettings);
  route('/account/myspace/project', projectList);
  route('/account/myspace/project/new', projectNew);
  route('/account/myspace/project/:id', projectDetail);
  route('/account/myspace/project/:id/:tab', projectDetail);
  route('/account/myspace/project/:id/:tab/:leaf', projectDetail);
  route('/project/:id', projectDetail);
  route('/project/:id/:tab', projectDetail);
  route('/project/:id/:tab/:leaf', projectDetail);

  registerAuth();
}

async function start() {
  if (window.__INFINITY_STATIC__) {
    const { installStaticBackend } = await import('./static-backend.js');
    installStaticBackend();
  }
  await boot();
  if (window.__infinityBootStage) window.__infinityBootStage('booted');
  registerRoutes();
  await render();
  if (window.__infinityBootStage) window.__infinityBootStage('rendered');
  installContextMenu();
  installCommandPalette();
  // 等首屏真的有内容再收起载入页，避免中间闪一下三点加载。
  if (typeof window.__infinityBootDone === 'function') {
    const done = window.__infinityBootDone;
    window.__infinityBootDone = null;
    const host = document.getElementById('app');
    const startedAt = performance.now();
    const waitForPaint = () => {
      const ready = host && host.querySelector(':scope > *:not(.boot)');
      if (ready || performance.now() - startedAt > 2600) {
        requestAnimationFrame(() => requestAnimationFrame(done));
        return;
      }
      requestAnimationFrame(waitForPaint);
    };
    waitForPaint();
  }
}

start();
