let domain_search_box = document.getElementById('domain_name');
let avail_table = document.getElementById('availability_table');
async function checkAvailability() {
    let fetch_res = await fetch('/checkDomainAvailability?domain_name=' + domain_search_box.value);
    let fetch_body = await fetch_res.json();
    if (!fetch_res.ok) {
        let msg = `Failed to fetch registrar for domain availability (HTTP ${fetch_res.status}, Status: ${fetch_body.status_text})`;
        alert(msg);
        console.error(msg + '\n' + JSON.stringify(fetch_body));
        return;
    }
    
    table_inner_html = "<tr><th>Domain Name</th><th>Availability</th><th></th></tr>";
    table_inner_html += `
    <tr>
        <td>${fetch_body.domain_name}</td>
        <td>${fetch_body.status_text === 'DOMAIN_ALREADY_REGISTERED' ? 'Unavailable' : (fetch_body.can_register ? 'Available' : 'Not Supported')}</td>
        <td><a href="${fetch_body.tos}" target="_blank">ToS</a></td>
        <td><button onclick="getDomain('${fetch_body.domain_name.replaceAll('\\','\\\\').replaceAll('\'', '\\\'')}')"${fetch_body.can_register ? '' : ' disabled'}>Get It Now</button></td>
    </tr>
    `;
    
    avail_table.innerHTML = table_inner_html;
    avail_table.style.display = 'table';
}

async function getDomain(domain_name) {
    // Make the request
    let url = new URL(window.location.origin + '/registerDomain');
    let fetch_res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            'domain_name': domain_name
        })
    });
    let fetch_body = await fetch_res.json();
    if (fetch_body['success']) {
        window.location.href = '/manageDomain?domain_name=' + fetch_body['domain_name'];
    } else {
        console.error(fetch_res);
        console.error(fetch_body);
    }
}

let all_domain_records = [];
var default_ttl_str;
async function updateManageDomainsPage() {
    // Identify the domain name
    let params = new URL(document.location.toString()).searchParams;
    let selected_domain_txt = params.get('domain_name');
    let selected_domain_number = undefined;
    // Load the list of domains
    let list = document.getElementById('select_domain_menu_list');
    let fetch_res = await fetch(window.location.origin + '/manageDomain/listDomains');
    let fetch_body = await fetch_res.json();
    let list_inner_html = '';
    for (let domain_number in fetch_body) {
        let domain = fetch_body[domain_number];
        if (domain['domain_name'] === selected_domain_txt || domain['domain_name_original'] === selected_domain_txt) {
            selected_domain_number = domain_number;
        }
        list_inner_html += `<li><a href="/manageDomain?domain_name=${domain['domain_name']}">${domain['domain_name_original']}</a></li>`;
    }
    if (list_inner_html.endsWith('<br>')) list_inner_html = list_inner_html.slice(0,-4);
    list.innerHTML = list_inner_html;
    
    // Load the domain name
    let domain_name_field = document.getElementById('domain_name_txt');
    domain_name_field.innerText = fetch_body[selected_domain_number]['domain_name_original'];
    if (fetch_body[selected_domain_number]['domain_name_original'] !== fetch_body[selected_domain_number]['domain_name']) {
        domain_name_field.innerText += ` (${fetch_body[selected_domain_number]['domain_name']})`;
    }
    
    // Load the domain records
    let fetch_res_rec = await fetch(`${window.location.origin}/manageDomains/getRecords/${fetch_body[selected_domain_number]['domain_name']}`); // rec = records
    if (!fetch_res_rec.ok) return;
    let fetch_body_rec = await fetch_res_rec.json();
    all_domain_records = fetch_body_rec['records'];
    let records_table = document.getElementById('records_table');
    let skipped_records_count = 0;
    let default_ttl_int = fetch_body_rec['ttl_default'];
    default_ttl_str = default_ttl_int === undefined ? '' : default_ttl_int;
    console.log(fetch_body_rec);
    for (let record_number in fetch_body_rec['records']) {
        let record = fetch_body_rec['records'][record_number];
        if (!['A', 'AAAA', 'TXT'].includes(record['type'])) {
            skipped_records_count++;
            continue;
        }
        let type_td = `<select id="type_record_${record_number}_select" onchange="updateRecordInput(this)" data-original="${record['type']}">`;
        type_td += `<option value="A"${record['type'] === 'A' ? ' selected' : ''}>A</option>`;
        type_td += `<option value="AAAA"${record['type'] === 'AAAA' ? ' selected' : ''}>AAAA</option>`;
        type_td += `<option value="TXT"${record['type'] === 'TXT' ? ' selected' : ''}>TXT</option>`;
        type_td += '</select>';
        let name_td = `<input type="text" value="${record['name']}" id="name_record_${record_number}_input" data-original="${record['name']}" onchange="updateRecordInput(this);" onkeypress="this.onchange();" onpaste="this.onchange();" oninput="this.onchange();">`;
        let ttl_td = `<input type="text" value="${record['ttl'] === undefined ? '' : record['ttl']}" placeholder="${default_ttl_str}" id="ttl_record_${record_number}_input" data-original="${record['ttl'] === undefined ? '' : record['ttl']}" onchange="updateRecordInput(this);" onkeypress="this.onchange();" onpaste="this.onchange();" oninput="this.onchange();">`;
        let data_td = `<input type="text" value="${record['data']}" id="data_record_${record_number}_input" data-original="${record['data']}" onchange="updateRecordInput(this);" onkeypress="this.onchange();" onpaste="this.onchange();" oninput="this.onchange();">`;
        records_table.innerHTML = records_table.innerHTML.replace('<!--tr-->',
            `<tr id="records_${record_number}">
            <td id="type_record_${record_number}">${type_td}</td>
            <td id="name_record_${record_number}">${name_td}</td>
            <td id="ttl_record_${record_number}">${ttl_td}</td>
            <td id="data_record_${record_number}">${data_td}</td>
            <td id="save_record_${record_number}"><button id="save_record_btn_${record_number}" onclick="saveRecord(this);" disabled>Nothing To Save</button></td>
            <td id="del_record_${record_number}"><button id="del_record_btn_${record_number}" onclick="deleteRecord(this)">Delete Record</button></td>
            </tr>
            <!--tr-->`
        );
    }
}

function updateRecordInput(box) {
    let id = parseInt(box.parentElement.parentElement.id.slice(8));
    let save_record_button = document.getElementById(`save_record_btn_${id}`);
    let type_sel = document.getElementById(`type_record_${id}_select`);
    let name_txt = document.getElementById(`name_record_${id}_input`);
    let ttl_txt = document.getElementById(`ttl_record_${id}_input`);
    let data_txt = document.getElementById(`data_record_${id}_input`);
    if (
        type_sel.value === type_sel.getAttribute('data-original') &&
        name_txt.value === name_txt.getAttribute('data-original') &&
        ttl_txt.value === ttl_txt.getAttribute('data-original') &&
        data_txt.value === data_txt.getAttribute('data-original')
    ) {
        save_record_button.innerText = 'Nothing To Save';
        save_record_button.disabled = true;
    } else {
        save_record_button.innerText = 'Save And Refresh Page';
        save_record_button.disabled = false;
    }
}

async function saveRecord(button) {
    if (button.disabled) return;
    
    let conf = confirm('WARNING: This action will refresh the page. Continue?');
    
    if (conf !== true) return;
    
    let id = parseInt(button.parentElement.parentElement.id.slice(8));
    let type_sel = document.getElementById(`type_record_${id}_select`);
    let name_txt = document.getElementById(`name_record_${id}_input`);
    let ttl_txt = document.getElementById(`ttl_record_${id}_input`);
    let data_txt = document.getElementById(`data_record_${id}_input`);
    
    let params = new URL(document.location.toString()).searchParams;
    let domain_name = params.get('domain_name');
    
    let fetch_res = await fetch(window.location.origin + '/manageDomains/updateRecord', {
        'method': 'PATCH',
        'headers': {
            'Content-Type': 'application/json'
        },
        'body': JSON.stringify({
            'domain_name': domain_name,
            'record_type': type_sel.value,
            'record_name': name_txt.value,
            'record_ttl': ttl_txt.value,
            'record_data': data_txt.value,
            'record_id': id
        })
    });
    
    if (fetch_res.ok) {
        window.location.reload();
    } else {
        alert(`Server returned error ${fetch_res.status}. See console for details.`);
        try {
            console.error(await fetch_res.json());
        } catch {
            console.error('Unable to read the response sent by the server as JSON');
        }
    }
}

async function deleteRecord(button) {
    if (button.disabled) return;
    
    let id = parseInt(button.parentElement.parentElement.id.slice(8));
    let type = document.getElementById(`type_record_${id}_select`).value;
    let name = document.getElementById(`name_record_${id}_input`).value;
    let ttl = document.getElementById(`ttl_record_${id}_input`).value;
    let data = document.getElementById(`data_record_${id}_input`).value;
    
    let conf = confirm(`WARNING: This action will refresh the page and delete the record ${name} ${ttl} IN ${type} ${data}. Continue?`);
    
    if (conf !== true) return;
    
    let params = new URL(document.location.toString()).searchParams;
    let domain_name = params.get('domain_name');
    
    let fetch_res = await fetch(window.location.origin + '/manageDomains/deleteRecord', {
        'method': 'DELETE',
        'headers': {
            'Content-Type': 'application/json'
        },
        'body': JSON.stringify({
            'domain_name': domain_name,
            'record_id': id
        })
    });
    
    if (fetch_res.ok) {
        window.location.reload();
    } else {
        alert(`Server returned error ${fetch_res.status}. See console for details.`);
        try {
            console.error(await fetch_res.json());
        } catch {
            console.error('Unable to read the response sent by the server as JSON');
        }
    }
}

function createRecordRow() {
    let records_table = document.getElementById('records_table');
    let record_number = all_domain_records.length;
    
    let type_td = `<select id="type_record_${record_number}_select" onchange="updateRecordInput(this)">`;
        type_td += `<option value="A">A</option>`;
        type_td += `<option value="AAAA">AAAA</option>`;
        type_td += `<option value="TXT">TXT</option>`;
        type_td += '</select>';
    
    let name_td = `<input type="text" id="name_record_${record_number}_input">`;
    let ttl_td = `<input type="text" placeholder="${default_ttl_str}" id="ttl_record_${record_number}_input">`;
    let data_td = `<input type="text" id="data_record_${record_number}_input">`;
    
    records_table.innerHTML = records_table.innerHTML.replace('<!--tr-->',
            `<tr id="records_${record_number}">
            <td id="type_record_${record_number}">${type_td}</td>
            <td id="name_record_${record_number}">${name_td}</td>
            <td id="ttl_record_${record_number}">${ttl_td}</td>
            <td id="data_record_${record_number}">${data_td}</td>
            <td id="save_record_${record_number}"><button id="save_record_btn_${record_number}" onclick="saveRecord(this);">Save And Refresh Page</button></td>
            <td id="del_record_${record_number}"><button id="del_record_btn_${record_number}" disabled>Delete Record</td>
            </tr>
            <!--tr-->`
        );
    
    let button = document.getElementById('createRecordButton');
    button.disabled = true;
}

function loadTheme() {
    let savedTheme = localStorage.getItem('theme');
    if (savedTheme !== null) {
        switch (savedTheme) {
            case 'darkMode':
                document.body.classList.add('darkTheme');
                return;
            case 'lightMode':
                return;
        }
    }
    
    document.body.classList.toggle('darkTheme', window.matchMedia('(prefers-color-scheme: dark)').matches);
}

loadTheme();

function toggleDarkMode() {
    let darkModeAlready = document.body.classList.contains('darkTheme');
    document.body.classList.forEach((v,k,p) => {
        if (v.endsWith('Theme')) {
            document.body.classList.remove(v);
        }
    });
    document.body.classList.toggle('darkTheme', !darkModeAlready);
    localStorage.setItem('theme', darkModeAlready ? 'lightMode' : 'darkMode');
}