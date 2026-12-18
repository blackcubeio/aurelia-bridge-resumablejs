<?php

declare(strict_types=1);

/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

/**
 * THE PHP SERVER OF THE TESTS OF @blackcube/aurelia-bridge-resumablejs — the three actions of blackcube/resumable, its
 * server side, under the built-in server of PHP (`php -S`), on the store `test/server-php/store` (emptied by
 * `test/global-setup.ts` before the tests, removed after them):
 * - GET/POST /upload → ResumableUploadHandler
 * - GET /upload/preview → ResumablePreviewHandler
 * - DELETE /upload/delete → ResumableDeleteHandler
 * - /unreadable → an answer Resumable.js cannot read (200, plain text), as a server out of contract gives
 * A request carrying an X-CSRF-Token other than CSRF_TOKEN is refused (422), as the CSRF check of an application
 * refuses it. The page of the tests is on another origin: the CORS are answered.
 */

use Blackcube\FileProvider\FileProvider;
use Blackcube\FileProvider\Flysystem\FlysystemLocal;
use Blackcube\Resumable\Handlers\ResumableDeleteHandler;
use Blackcube\Resumable\Handlers\ResumablePreviewHandler;
use Blackcube\Resumable\Handlers\ResumableUploadHandler;
use Blackcube\Resumable\ResumableConfig;
use Blackcube\Resumable\ResumableService;
use Nyholm\Psr7\Factory\Psr17Factory;
use Nyholm\Psr7Server\ServerRequestCreator;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Yiisoft\Aliases\Aliases;
use Yiisoft\DataResponse\Formatter\JsonFormatter;
use Yiisoft\DataResponse\ResponseFactory\JsonResponseFactory;

require __DIR__ . '/vendor/autoload.php';

/** The CSRF token the server accepts. */
const CSRF_TOKEN = 'bench-csrf-token';

/**
 * The request served: a preflight answered by the CORS, a token refused, an action of blackcube/resumable.
 */
function serve(ServerRequestInterface $request, Psr17Factory $psr17Factory): ResponseInterface
{
    $path = $request->getUri()->getPath();
    $csrfToken = $request->getHeaderLine('X-CSRF-Token');

    if ($request->getMethod() === 'OPTIONS') {
        $response = $psr17Factory->createResponse(204)
            ->withHeader('Access-Control-Allow-Methods', $request->getHeaderLine('Access-Control-Request-Method'))
            ->withHeader('Access-Control-Allow-Headers', $request->getHeaderLine('Access-Control-Request-Headers'));
    } elseif ($csrfToken !== '' && $csrfToken !== CSRF_TOKEN) {
        $response = $psr17Factory->createResponse(422);
    } elseif ($path === '/unreadable') {
        $response = $psr17Factory->createResponse(200)
            ->withHeader('Content-Type', 'text/plain')
            ->withBody($psr17Factory->createStream('stored'));
    } else {
        $store = __DIR__ . '/store';

        $aliases = new Aliases();
        $fileProvider = new FileProvider($aliases);
        $fileProvider->addFilesystem('@bltmp', new FlysystemLocal($store . '/bltmp'));
        $fileProvider->addFilesystem('@blfs', new FlysystemLocal($store . '/blfs'));

        $resumableConfig = new ResumableConfig(
            chunkSize: 524288,
            uploadEndpoint: '/upload',
            previewEndpoint: '/upload/preview',
            deleteEndpoint: '/upload/delete',
            thumbnailWidth: 200,
            thumbnailHeight: 200,
        );
        $resumableService = new ResumableService($fileProvider, $resumableConfig);

        $response = match ($path) {
            '/upload' => (new ResumableUploadHandler(
                $psr17Factory,
                new JsonResponseFactory($psr17Factory, new JsonFormatter()),
                $resumableService,
                $resumableConfig,
            ))->handle($request),
            '/upload/preview' => (new ResumablePreviewHandler(
                $psr17Factory,
                $psr17Factory,
                $resumableService,
                $resumableConfig,
                $aliases,
            ))->handle($request),
            '/upload/delete' => (new ResumableDeleteHandler(
                $psr17Factory,
                $resumableService,
            ))->handle($request),
            default => $psr17Factory->createResponse(404),
        };
    }

    $origin = $request->getHeaderLine('Origin');
    if ($origin !== '') {
        $response = $response
            ->withHeader('Access-Control-Allow-Origin', $origin)
            ->withHeader('Access-Control-Allow-Credentials', 'true');
    }

    return $response;
}

$psr17Factory = new Psr17Factory();
$creator = new ServerRequestCreator(
    $psr17Factory,
    $psr17Factory,
    $psr17Factory,
    $psr17Factory,
);
$response = serve($creator->fromGlobals(), $psr17Factory);

http_response_code($response->getStatusCode());
foreach ($response->getHeaders() as $name => $values) {
    foreach ($values as $value) {
        header($name . ': ' . $value, false);
    }
}
$body = $response->getBody();
if ($body->isSeekable() === true) {
    $body->rewind();
}
while ($body->eof() === false) {
    echo $body->read(8192);
}

return true;
