from app.services.llm_service import generer_rapport
print(generer_rapport("Le patient se plaint d'insomnie depuis trois semaines, " \
"humeur triste, pas d'idées suicidaires. Je prescris 25 mg de sertraline le matin, revoir dans 2 semaines."))