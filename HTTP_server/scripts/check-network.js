// Run:  npm run check:net
// Tests, from THIS machine, every outside service the app uses, and says what is blocked.

        const t = Date.now();
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
            const good = res.ok;
            if (good) okCount++;
            console.log(`${good ? 'OK  ' : 'FAIL'}  ${name}  HTTP ${res.status}  ${Date.now() - t} ms`);
        } catch (err) {
            console.log(`FAIL  ${name}  ${reason(err)}  ${Date.now() - t} ms`);
        }
    }
    for (const endpoint of OVERPASS) {
        const t = Date.now();
        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: '*/*', 'User-Agent': UA },
                body: new URLSearchParams({ data: '[out:json][timeout:10];node(1);out;' }),
                signal: AbortSignal.timeout(15000),
            });
            if (res.ok) okCount++;
            console.log(`${res.ok ? 'OK  ' : 'FAIL'}  Nearby places   (${new URL(endpoint).host})  HTTP ${res.status}  ${Date.now() - t} ms`);
        } catch (err) {
            console.log(`FAIL  Nearby places   (${new URL(endpoint).host})  ${reason(err)}  ${Date.now() - t} ms`);
        }
    }
    console.log(okCount === total
        ? '\nEverything is reachable.'
        : '\nSome services are unreachable from this machine. Send this output to whoever is helping you.');
})();
