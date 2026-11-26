import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import '@angular/compiler';
import { of, throwError, Subject } from 'rxjs';

// Carga los componentes TypeScript reales sin crear otro proyecto de pruebas.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith('.ts') && specifier.startsWith('.') && !/\.(m?js|json|ts)$/.test(specifier)) specifier += '.ts';
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('.ts')) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
    }).outputText;
    return { format: 'module', source, shortCircuit: true };
  },
});
const { PublishComponent } = await import('../src/app/pages/publish/publish.component.ts');
const { RecipeDetailComponent } = await import('../src/app/pages/recipe-detail/recipe-detail.component.ts');
const { CommunityComponent } = await import('../src/app/pages/community/community.component.ts');
const { routes } = await import('../src/app/app.routes.ts');

const recipe = { id: 'test', title: 'Pan con tomate', description: 'Preparación sencilla', author: 'Prueba', owner: 'user', recipeType: 'Plato principal', tags: [], comments: [], category: 'Cena', prepMinutes: 5, imageUrl: '', ingredients: ['Pan'], steps: ['Servir'] };
const auth = { user: { id: 'user', role: 'user' }, canManage: owner => owner === 'user' };
const catalog = { getAll: () => of([]) };
const route = id => ({ snapshot: { paramMap: { get: () => id } } });

test('publicar y editar conservan el contenido y navegan al detalle correcto', () => {
  const navigations = [];
  const router = { navigate: path => navigations.push(path) };
  const writes = [];
  const service = {
    getById: id => { assert.equal(id, recipe.id); return of(recipe); },
    create: input => { writes.push(input); return of({ ...input, id: recipe.id }); },
    update: (id, input) => { assert.equal(id, recipe.id); writes.push(input); return of({ ...input, id }); },
  };
  const form = new PublishComponent(service, route(null), router, auth, catalog);
  form.draft = { ...recipe, ingredients: 'Pan\n\nTomate', steps: 'Cortar\nServir' };
  form.save({ invalid: true });
  assert.equal(writes.length, 0);
  form.save({ invalid: false });
  assert.deepEqual(writes[0].ingredients, ['Pan', 'Tomate']);
  assert.deepEqual(navigations[0], ['/recipes', recipe.id]);
  assert.equal(routes.find(item => item.path === 'recipes/:id').component, RecipeDetailComponent);
  const edit = new PublishComponent(service, route(recipe.id), router, auth, catalog);
  edit.ngOnInit();
  assert.equal(edit.draft.title, recipe.title);
  edit.draft.title = 'Pan editado';
  edit.save({ invalid: false });
  assert.equal(writes[1].title, 'Pan editado');
  assert.deepEqual(navigations[1], ['/recipes', recipe.id]);
  const detail = new RecipeDetailComponent(route(recipe.id), {
    getById: () => of(recipe), delete: id => { assert.equal(id, recipe.id); return of(undefined); },
  }, router, auth);
  detail.ngOnInit();
  detail.remove();
  assert.deepEqual(navigations[2], ['/comunidad']);
});

test('Comunidad pide páginas y reinicia la consulta al aplicar filtros', () => {
  const calls = [];
  const community = new CommunityComponent({ getPage: (...args) => {
    calls.push(args);
    return of({ data: [recipe], page: args[0], total: 7, totalPages: args[1] ? 1 : 2 });
  } }, catalog);
  community.ngOnInit();
  assert.equal(community.totalPages, 2);
  community.loadPage(2);
  assert.equal(community.page, 2);
  community.query = 'Pan'; community.selectedCategory = 'Cena';
  community.filterRecipes();
  assert.equal(community.page, 1);
  assert.deepEqual(calls[2], [1, 'Pan', 'Cena', '', '', 'recent']);
  community.query = 'Sin aplicar';
  community.loadPage(1);
  assert.equal(calls[3][1], 'Pan');
  community.selectedSort = 'popular';
  community.filterRecipes();
  assert.equal(calls[4][5], 'popular');
});

test('un guardado fallido permite reintentar y no navega', () => {
  const form = new PublishComponent({ create: () => throwError(() => ({ status: 400, error: { errors: { imageUrl: 'Imagen inválida' } } })) }, route(null), {
    navigate: () => assert.fail('No debe navegar cuando el guardado falla'),
  }, auth, catalog);
  form.save({ invalid: false });
  assert.equal(form.saving, false);
  assert.ok(form.error);
  assert.equal(form.fieldErrors.imageUrl, 'Imagen inválida');
});

const { BotComponent } = await import('../src/app/pages/bot/bot.component.ts');
test('bot: inicio, ayuda y despedida sin conservar contexto', () => {
  const bot = new BotComponent({getAll: () => of([])}, {getAll: () => of([])});
  assert.equal(bot.started, false);
  bot.start(); assert.match(bot.message, /Hola/);
  bot.help('publish'); assert.equal(bot.destination, '/publicar');
  bot.help('search'); assert.equal(bot.destination, '/');
  bot.help('contact'); assert.match(bot.message, /contacto@example.com/);
  bot.end(); assert.equal(bot.started, false); assert.match(bot.message, /Hasta pronto/);
  bot.start(); assert.equal(bot.destination, ''); assert.equal(bot.suggestion, undefined);
  assert.equal(new BotComponent({}, {}).message, '');
});
test('bot: consulta tipos y sugiere solo una receta del tipo elegido', () => {
  const bot = new BotComponent({getAll: () => of([{kind:'type',name:'Plato principal'},{kind:'type',name:'Acompañamiento'},{kind:'category',name:'Cena'}])}, {
    getAll: type => { assert.equal(type, 'Plato principal'); return of([{...recipe,id:'a'},{...recipe,id:'b'},{...recipe,id:'c',recipeType:'Acompañamiento'}]); },
  });
  bot.start(); bot.chooseType(); assert.equal(bot.types.length, 2);
  const random = Math.random;
  try { Math.random = () => 0.99; bot.suggest('Plato principal'); assert.equal(bot.suggestion.id, 'b'); }
  finally { Math.random = random; }
  assert.equal(bot.loading, false);
});
test('bot: sin resultados, 404 y error de conexión', () => {
  const bot = new BotComponent({getAll: () => of([])}, {getAll: () => of([])});
  bot.start(); bot.chooseType(); assert.match(bot.message, /No encontré tipos/);
  bot.suggest('Plato principal'); assert.match(bot.message, /No encontré recetas/);
  for (const status of [404, 0]) {
    const failed = new BotComponent({getAll: () => throwError(() => ({status}))}, {getAll: () => throwError(() => ({status}))});
    failed.start(); failed.chooseType(); assert.equal(failed.loading, false); assert.match(failed.message, status === 404 ? /No encontré/ : /No pude/);
    failed.suggest('Plato principal'); assert.equal(failed.loading, false); assert.match(failed.message, status === 404 ? /No encontré/ : /No pude/);
  }
});
test('bot: una respuesta tardía no cambia la despedida', () => {
  const response = new Subject();
  const bot = new BotComponent({getAll: () => response}, {});
  bot.start(); bot.chooseType(); bot.end(); const farewell = bot.message;
  response.next([{kind:'type',name:'Plato principal'}]);
  assert.equal(bot.message, farewell); assert.deepEqual(bot.types, []);
});

const { RecipeListComponent } = await import('../src/app/pages/recipe-list/recipe-list.component.ts');
test('slider: cambia en ambos sentidos y vuelve al inicio', () => {
  const page = new RecipeListComponent({});
  assert.equal(page.slide, 0);
  page.changeSlide(-1); assert.equal(page.slide, 2);
  page.changeSlide(1); assert.equal(page.slide, 0);
  page.changeSlide(1); assert.equal(page.slide, 1);
  page.changeSlide(1); assert.equal(page.slide, 2);
  page.changeSlide(1); assert.equal(page.slide, 0);
});


test('likes: aplica la respuesta del servidor, bloquea duplicados y permite reintentar', () => {
  const response = new Subject();
  const calls = [];
  const service = { setLike: (id, liked) => { calls.push([id, liked]); return response; } };
  const detail = new RecipeDetailComponent(route(recipe.id), service, {}, auth);
  detail.recipe = { ...recipe, likes: [] };
  detail.toggleLike(); detail.toggleLike();
  assert.deepEqual(calls, [[recipe.id, true]]);
  response.next(['user']); response.complete();
  assert.equal(detail.liked, true); assert.equal(detail.likeBusy, false);
  service.setLike = (id, liked) => { assert.equal(liked, false); return throwError(() => ({})); };
  detail.toggleLike();
  assert.equal(detail.liked, true); assert.equal(detail.likeBusy, false); assert.ok(detail.error);
  service.setLike = () => of([]);
  detail.toggleLike(); assert.equal(detail.liked, false);
  const guest = new RecipeDetailComponent(route(recipe.id), { setLike: () => assert.fail('Requiere sesión') }, {}, {user: undefined});
  guest.recipe = recipe; guest.toggleLike();
});

const { Injector, runInInjectionContext } = await import('@angular/core');
const { HttpRequest } = await import('@angular/common/http');
const { Router } = await import('@angular/router');
const { firstValueFrom } = await import('rxjs');
const { AuthService } = await import('../src/app/services/auth.service.ts');
const { authInterceptor } = await import('../src/app/interceptors/auth.interceptor.ts');
const { authGuard, adminGuard } = await import('../src/app/guards/auth.guard.ts');

function withSessionStorage(run) {
  const prev = globalThis.sessionStorage;
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  return Promise.resolve(run(store)).finally(() => {
    if (prev === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = prev;
  });
}

test('AuthService: getToken, restauración en 401 vs fallo de red y logout con redirección', () =>
  withSessionStorage(async () => {
    const navs = [];
    const router = { navigateByUrl: url => navs.push(url) };
    sessionStorage.setItem('token', 'tok-1');
    const keepOnOffline = new AuthService({ get: () => throwError(() => ({ status: 0 })) }, router);
    assert.equal(keepOnOffline.getToken(), 'tok-1');

    const clearOn401 = new AuthService({ get: () => throwError(() => ({ status: 401 })) }, router);
    assert.equal(clearOn401.getToken(), null);

    let tokenDuringChange = null;
    const svc = new AuthService({
      post: () => of({ user: { id: 'u1', role: 'user' }, token: 'tok-2' }),
    }, router);
    const sub = svc.changes.subscribe(user => { if (user) tokenDuringChange = svc.getToken(); });
    await firstValueFrom(svc.login('a@b.com', 'secret123'));
    sub.unsubscribe();
    assert.equal(tokenDuringChange, 'tok-2');

    sessionStorage.removeItem('token');
    const offlineSvc = new AuthService({ post: () => throwError(() => ({ status: 0 })) }, router);
    sessionStorage.setItem('token', 'tok-3');
    await firstValueFrom(offlineSvc.logout());
    assert.equal(offlineSvc.getToken(), null);
    assert.equal(offlineSvc.user, undefined);
    assert.deepEqual(navs, ['/perfil']);
  }));

test('authInterceptor: adjunta Bearer y limpia sesión en 401 fuera de /api/auth/', async () => {
  const events = [];
  let token = 'jwt-abc';
  const injector = Injector.create({
    providers: [
      { provide: AuthService, useValue: { getToken: () => token, clearSession: () => { token = null; events.push('cleared'); } } },
      { provide: Router, useValue: { navigateByUrl: url => events.push('nav:' + url) } },
    ],
  });
  let sent;
  await firstValueFrom(runInInjectionContext(injector, () =>
    authInterceptor(new HttpRequest('GET', 'http://localhost:3000/api/recipes'), req => { sent = req; return of({}); })));
  assert.equal(sent.headers.get('Authorization'), 'Bearer jwt-abc');

  await assert.rejects(() => firstValueFrom(runInInjectionContext(injector, () =>
    authInterceptor(new HttpRequest('POST', 'http://localhost:3000/api/auth/login', {}), () => throwError(() => ({ status: 401 }))))));
  assert.deepEqual(events, []);

  await assert.rejects(() => firstValueFrom(runInInjectionContext(injector, () =>
    authInterceptor(new HttpRequest('POST', 'http://localhost:3000/api/recipes', {}), () => throwError(() => ({ status: 401 }))))));
  assert.deepEqual(events, ['cleared', 'nav:/perfil']);
  assert.equal(token, null);

  await firstValueFrom(runInInjectionContext(injector, () =>
    authInterceptor(new HttpRequest('GET', 'http://localhost:3000/api/recipes'), req => { sent = req; return of({}); })));
  assert.equal(sent.headers.has('Authorization'), false);
});

test('authGuard y adminGuard protegen las rutas privadas y esperan sesión al recargar', async () => {
  const redirect = { url: '/perfil' };
  let state = { token: null, user: undefined, session: of(undefined) };
  const injector = Injector.create({
    providers: [
      { provide: AuthService, useValue: {
        getToken: () => state.token,
        get user() { return state.user; },
        waitForSession: () => state.session,
      } },
      { provide: Router, useValue: { createUrlTree: path => { assert.deepEqual(path, ['/perfil']); return redirect; } } },
    ],
  });
  assert.equal(runInInjectionContext(injector, () => authGuard({}, {})), redirect);
  state.token = 'tok';
  assert.equal(runInInjectionContext(injector, () => authGuard({}, {})), true);
  state.session = of({ id: '1', role: 'user' });
  assert.equal(await firstValueFrom(runInInjectionContext(injector, () => adminGuard({}, {}))), redirect);
  state.session = of({ id: '2', role: 'admin' });
  assert.equal(await firstValueFrom(runInInjectionContext(injector, () => adminGuard({}, {}))), true);
  assert.deepEqual(routes.find(r => r.path === 'publicar').canActivate, [authGuard]);
  assert.deepEqual(routes.find(r => r.path === 'recipes/:id/editar').canActivate, [authGuard]);
  assert.deepEqual(routes.find(r => r.path === 'admin').canActivate, [adminGuard]);
  assert.equal(routes.find(r => r.path === '').canActivate, undefined);
});
