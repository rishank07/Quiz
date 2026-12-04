(function () {
    'use strict';

    const subject = 'Computer PYQs';
    const folder = new URL('./computer-pyqs-data/', document.currentScript.src);
    const chapters = {
        "1. Introduction of Computer": {"hi":"कंप्यूटर का परिचय","questions":270,"sections":11,"filename":"01-d61b9d47c5.json"},
        "2. Development of Computer": {"hi":"कंप्यूटर का विकास","questions":218,"sections":9,"filename":"02-080b3cd76a.json"},
        "3. Input & Output": {"hi":"इनपुट और आउटपुट","questions":258,"sections":11,"filename":"03-f72cbd7fae.json"},
        "4. Memory": {"hi":"मेमोरी","questions":281,"sections":12,"filename":"04-045b345964.json"},
        "5. Software": {"hi":"सॉफ्टवेयर","questions":306,"sections":13,"filename":"05-0a1df1e0c8.json"},
        "6. Data Communications": {"hi":"डेटा संचार","questions":258,"sections":11,"filename":"06-f8b3d454ce.json"},
        "7. Internet & Technology": {"hi":"इंटरनेट और प्रौद्योगिकी","questions":670,"sections":27,"filename":"07-a272ab53f4.json"},
        "8. Microsoft Office": {"hi":"माइक्रोसॉफ्ट ऑफिस","questions":982,"sections":40,"filename":"08-7efdd5022e.json"}
    };
    const names = Object.keys(chapters);
    const chapterHindi = Object.fromEntries(names.map(name => [name, chapters[name].hi]));
    const total = names.reduce((sum, name) => sum + chapters[name].questions, 0);
    const requests = new Map();

    function loadChapter(name) {
        if (!Object.hasOwn(chapters, name)) return Promise.reject(new Error('Unknown Computer PYQ chapter'));
        if (requests.has(name)) return requests.get(name);

        const { filename, sections } = chapters[name];
        const request = fetch(new URL(filename, folder), { cache: 'force-cache' })
            .then(response => {
                if (!response.ok) throw new Error('Could not load ' + name + ' (' + response.status + ')');
                return response.json();
            })
            .then(data => {
                if (!Array.isArray(data) || data.length !== sections) throw new Error('Invalid question data for ' + name);
                return data;
            })
            .catch(error => {
                requests.delete(name);
                throw error;
            });
        requests.set(name, request);
        return request;
    }

    async function load() {
        const entries = await Promise.all(names.map(async name => [name, await loadChapter(name)]));
        return { [subject]: Object.fromEntries(entries) };
    }

    window.EFPComputerPyqBank = { subject, chapters, names, chapterHindi, total, loadChapter, load };
})();
