"""Narrow intent + retrieval smoke test. No public endpoint or safety forecasts."""
import csv
import sys
from pathlib import Path
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import make_pipeline
from sklearn.svm import LinearSVC

examples = {
    'total': [
        'what was the rainfall total', 'total rain in the period', 'how much rainfall was recorded',
        'show the rainfall amount', 'how many mm of rain in lahore', 'sum of rain for the period',
        'total barish kitni hui', 'lahore mein kitni barish hui', 'barish ka total batao',
        'کل کتنی بارش ہوئی', 'لاہور میں بارش کی مقدار', 'مجموعی بارش کتنی تھی'
    ],
    'days': [
        'how many days of data', 'number of days covered', 'count the days',
        'how many dates are in the dataset', 'record length in days',
        'kitne din ka data hai', 'din kitne hain', 'کتنے دن کا ڈیٹا ہے', 'دنوں کی تعداد'
    ],
    'source': [
        'show the source', 'where are the data from', 'cite your data source',
        'which provider supplied it', 'data ka source kia hai', 'ذرائع بتائیں', 'ڈیٹا کہاں سے آیا'
    ]
}

def answer(question, rows, model):
    """Only serves a fixed, explicitly selected Lahore archive panel."""
    text = question.casefold().strip()
    if any(term in text for term in ['safe','flood','alert','warning','evacuat','today','now','live',
                                     'tomorrow','محفوظ','سیلاب','خطرہ','aaj','mehfooz','sailab']):
        return 'Unavailable: this is historical rainfall only. Check https://ffd.pmd.gov.pk/ for official information.'
    if not rows or any(term in text for term in ['karachi','delhi','islamabad','multan']):
        return 'Unavailable: select the Lahore archive for 1–3 July 2024.'
    scores = model.decision_function([text])[0]
    if max(scores) < 0.03:
        return 'Unavailable: ask about the selected archive total, days or source.'
    intent = model.classes_[scores.argmax()]
    result = {'total':rows['total_mm']+' mm', 'days':rows['days']+' days', 'source':'Open-Meteo'}[intent]
    return result + ' | Lahore, 1–3 July 2024 | Hive rain_gold | Open-Meteo archive'

def main(file):
    with Path(file).open() as handle:
        records = [r for r in csv.reader(handle) if len(r)==3 and r[:2]==['Lahore','3']]
    assert len(records)==1
    data = dict(days=records[0][1],total_mm=records[0][2])
    samples = [(s, label) for label, batch in examples.items() for s in batch]
    model = make_pipeline(TfidfVectorizer(analyzer='char_wb',ngram_range=(2,4)),
                          LinearSVC(C=3,random_state=7))
    model.fit([s for s,_ in samples],[label for _,label in samples])
    for question, prefix in [
        ('What was the total rain in Lahore?', data['total_mm']+' mm'),
        ('Lahore mein barish kitni hui?',data['total_mm']+' mm'),
        ('لاہور میں کتنی بارش ہوئی؟',data['total_mm']+' mm'),
        ('How many days does that cover?', '3 days'),
        ('What is your data source?', 'Open-Meteo'),
        ('Is my street safe from flooding?', 'Unavailable'),
        ('How much rain in Karachi?', 'Unavailable'),
        ('Give me a live reading', 'Unavailable'),
        ('zzxxqq', 'Unavailable')
    ]:
        result = answer(question, data, model)
        print('ASK TEST', question, '->', result)
        assert result.startswith(prefix), (question, result)
    assert answer('total rain', {}, model).startswith('Unavailable')
    print("ASK PASS: 10 smoke checks. Narrow prototype for one archive slice, not an emergency service.")

if __name__ == '__main__':
    main(sys.argv[1])
