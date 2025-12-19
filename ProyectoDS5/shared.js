(() => {
    const CLIENTE_API = {
        urlBase: 'https://pokeapi.co/api/v2',
        obtenerPokemon: async (id) => {
            const respuesta = await fetch(`${CLIENTE_API.urlBase}/pokemon/${id}`);
            return respuesta.ok ? await respuesta.json() : null;
        },
        obtenerEspecie: async (url) => {
            const respuesta = await fetch(url);
            return respuesta.ok ? await respuesta.json() : null;
        },
        obtenerCadenaEvolucion: async (url) => {
            const respuesta = await fetch(url);
            return respuesta.ok ? await respuesta.json() : null;
        },
        obtenerDatosTipo: async (nombre) => {
            const respuesta = await fetch(`${CLIENTE_API.urlBase}/type/${nombre}`);
            return respuesta.ok ? await respuesta.json() : null;
        },
        obtenerHabilidad: async (id) => {
            const respuesta = await fetch(`${CLIENTE_API.urlBase}/ability/${id}`);
            return respuesta.ok ? await respuesta.json() : null;
        }
    };

    const ALMACENAMIENTO_LOCAL = {
        duracionCache: 300000,
        obtenerCache: () => {
            try {
                return JSON.parse(localStorage.getItem('cache_pokemon') || '{}');
            } catch {
                return {};
            }
        },
        guardarCache: (cache) => {
            try {
                localStorage.setItem('cache_pokemon', JSON.stringify(cache));
            } catch {}
        },
        limpiarCacheExpirado: () => {
            const cache = ALMACENAMIENTO_LOCAL.obtenerCache();
            const ahora = Date.now();
            let modificado = false;
            
            for (const clave in cache) {
                const entrada = cache[clave];
                if (!entrada || !entrada.timestamp) {
                    delete cache[clave];
                    modificado = true;
                    continue;
                }
                if ((ahora - entrada.timestamp) > ALMACENAMIENTO_LOCAL.duracionCache) {
                    delete cache[clave];
                    modificado = true;
                }
            }
            
            if (modificado) {
                ALMACENAMIENTO_LOCAL.guardarCache(cache);
            }
        },
        buscarEnCache: (termino) => {
            const cache = ALMACENAMIENTO_LOCAL.obtenerCache();
            const clave = termino.toString().toLowerCase();
            const ahora = Date.now();
            
            if (cache[clave] && cache[clave].timestamp && (ahora - cache[clave].timestamp) <= ALMACENAMIENTO_LOCAL.duracionCache) {
                return { datos: cache[clave].datos, desdeCache: true };
            }
            
            for (const k in cache) {
                const entrada = cache[k];
                if (!entrada || !entrada.timestamp || !entrada.datos) continue;
                if ((ahora - entrada.timestamp) > ALMACENAMIENTO_LOCAL.duracionCache) continue;
                if (String(entrada.datos.id) === clave || 
                    (entrada.datos.name && entrada.datos.name.toString().toLowerCase() === clave)) {
                    cache[clave] = { datos: entrada.datos, timestamp: entrada.timestamp };
                    ALMACENAMIENTO_LOCAL.guardarCache(cache);
                    return { datos: entrada.datos, desdeCache: true };
                }
            }
            
            return null;
        },
        guardarEnCache: (datos) => {
            const cache = ALMACENAMIENTO_LOCAL.obtenerCache();
            const entrada = { datos: datos, timestamp: Date.now() };
            if (datos.name) cache[datos.name.toString().toLowerCase()] = entrada;
            if (datos.id !== undefined) cache[String(datos.id)] = entrada;
            ALMACENAMIENTO_LOCAL.guardarCache(cache);
        },
        obtenerHistorico: () => {
            try {
                return JSON.parse(localStorage.getItem('registro_historico') || '[]');
            } catch {
                return [];
            }
        },
        guardarHistorico: (datos) => {
            const historico = ALMACENAMIENTO_LOCAL.obtenerHistorico();
            if (!historico.some(p => p.id === datos.id)) {
                historico.push({
                    id: datos.id,
                    nombre: datos.name.toUpperCase(),
                    imagen: datos.sprites.front_default,
                    tipos: datos.types.map(t => t.type.name.toUpperCase())
                });
                localStorage.setItem('registro_historico', JSON.stringify(historico));
            }
        },
        obtenerFavoritos: () => {
            try {
                return JSON.parse(localStorage.getItem('lista_favoritos') || '[]');
            } catch {
                return [];
            }
        },
        guardarFavoritos: (favoritos) => {
            localStorage.setItem('lista_favoritos', JSON.stringify(favoritos));
        },
        limpiarHistorico: () => {
            localStorage.removeItem('registro_historico');
        },
        limpiarFavoritos: () => {
            localStorage.removeItem('lista_favoritos');
        }
    };

    const MODO_APLICACION = {
        BUSQUEDA: 'busqueda',
        HISTORICO: 'historico',
        VS: 'vs',
        FAVORITOS: 'favoritos'
    };

    const APLICACION_PRINCIPAL = (() => {
        const referencias = {
            metodoBusqueda: document.getElementById("metodo-busqueda"),
            consultaBusqueda: document.getElementById("consulta-busqueda"),
            ejecutarBusqueda: document.getElementById("ejecutar-busqueda"),
            
            tarjetaResultado: document.getElementById("tarjeta-resultado"),
            visualizacionHabilidad: document.getElementById("visualizacion-habilidad"),
            notificacionError: document.getElementById("notificacion-error"),
            
            imagenCriatura: document.getElementById("imagen-criatura"),
            tituloCriatura: document.getElementById("titulo-criatura"),
            tiposCriatura: document.getElementById("tipos-criatura"),
            habilidadesCriatura: document.getElementById("habilidades-criatura"),
            estadisticasCriatura: document.getElementById("estadisticas-criatura"),
            iconoFavorito: document.getElementById("icono-favorito"),
            secuenciaEvolucion: document.getElementById("secuencia-evolucion"),
            
            destelloCaracteristica: document.getElementById("destello-caracteristica"),
            tituloCaracteristica: document.getElementById("titulo-caracteristica"),
            idCaracteristica: document.getElementById("id-caracteristica"),
            efectoCaracteristica: document.getElementById("efecto-caracteristica"),
            tituloGridCaracteristica: document.getElementById("titulo-grid-caracteristica"),
            gridCaracteristica: document.getElementById("grid-caracteristica")
        };

        let estadoBusqueda = { desdeCache: false };

        const utilidades = {
            ocultarPaneles: () => {
                if (referencias.tarjetaResultado) referencias.tarjetaResultado.style.display = "none";
                if (referencias.visualizacionHabilidad) referencias.visualizacionHabilidad.style.display = "none";
                if (referencias.notificacionError) referencias.notificacionError.style.display = "none";
            },
            mostrarCarga: () => {
                utilidades.ocultarPaneles();
                if (referencias.notificacionError) {
                    referencias.notificacionError.style.display = "block";
                    referencias.notificacionError.className = "notificacion-error";
                    referencias.notificacionError.innerHTML = `<span>CARGANDO DATOS...</span>`;
                }
            },
            mostrarError: (mensaje) => {
                utilidades.ocultarPaneles();
                if (referencias.notificacionError) {
                    referencias.notificacionError.style.display = "block";
                    referencias.notificacionError.className = "notificacion-error";
                    referencias.notificacionError.textContent = mensaje;
                }
            }
        };

        const renderizadorPokemon = {
            mostrar: (datosPokemon, datosEspecie, datosEvolucion, sprites, desdeCache = false) => {
                utilidades.ocultarPaneles();
                if (referencias.tarjetaResultado) referencias.tarjetaResultado.style.display = "block";
                // show source badge in detalles-criatura (DESDE EL API | DESDE CACHÉ)
                try {
                    if (referencias.tarjetaResultado) {
                        const existing = referencias.tarjetaResultado.querySelector('.vs-card-badge');
                        if (existing) existing.remove();
                        const badgeHtml = `<div class="vs-card-badge ${desdeCache ? 'cache' : 'api'}">${desdeCache ? 'DESDE CACHÉ' : 'DESDE EL API'}</div>`;
                        referencias.tarjetaResultado.insertAdjacentHTML('afterbegin', badgeHtml);
                    }
                } catch(e) {}
                if (referencias.imagenCriatura) {
                    referencias.imagenCriatura.innerHTML = `<img src="${datosPokemon.sprites.front_default}" alt="${datosPokemon.name}">`;
                }

                if (referencias.tituloCriatura) {
                    referencias.tituloCriatura.textContent = `#${datosPokemon.id} ${datosPokemon.name.toUpperCase()}`;
                }

                if (referencias.tiposCriatura) {
                    referencias.tiposCriatura.innerHTML = datosPokemon.types.map(t =>
                        `<span class="badge-tipo">${t.type.name.toUpperCase()}</span>`
                    ).join('');
                }

                if (referencias.habilidadesCriatura) {
                    const habilidadNormal = datosPokemon.abilities.find(a => !a.is_hidden);
                    const habilidadOculta = datosPokemon.abilities.find(a => a.is_hidden);
                    let htmlHabilidades = "";
                    
                    if (habilidadNormal) {
                        htmlHabilidades += `<span class="badge-habilidad-normal">
                            ${habilidadNormal.ability.name.charAt(0).toUpperCase() + habilidadNormal.ability.name.slice(1)}
                        </span>`;
                    }
                    
                    if (habilidadOculta) {
                        htmlHabilidades += `<span class="badge-habilidad-oculta">
                            ${habilidadOculta.ability.name.charAt(0).toUpperCase() + habilidadOculta.ability.name.slice(1)}
                            <span>(Oculta)</span>
                        </span>`;
                    }
                    
                    referencias.habilidadesCriatura.innerHTML = htmlHabilidades;
                }

                if (referencias.estadisticasCriatura) {
                    referencias.estadisticasCriatura.innerHTML = datosPokemon.stats.map(est => {
                        const porcentaje = Math.min(100, Math.round((est.base_stat / 100) * 100));
                        return `
                            <li class="pokemon-stat">
                                <span>${est.stat.name.toUpperCase()}:</span>
                                <div class="stat-barra-externa">
                                    <div class="stat-barra-interna" style="width: ${porcentaje}%"></div>
                                </div>
                            </li>
                        `;
                    }).join('');
                }

                renderizadorPokemon.actualizarFavorito(datosPokemon);
                renderizadorPokemon.mostrarEvolucion(datosPokemon, datosEvolucion, sprites);
            },

            actualizarFavorito: (datosPokemon) => {
                if (!referencias.iconoFavorito) return;

                referencias.iconoFavorito.innerHTML = `<button id="boton-favorito" class="corazon-emoji" title="">❤️</button>`;
                const boton = document.getElementById('boton-favorito');

                const actualizarEstado = () => {
                    const favoritos = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                    const esFavorito = favoritos.some(f => f.id === datosPokemon.id);
                    boton.title = esFavorito ? "Quitar de favoritos" : "Agregar a favoritos";
                    if (esFavorito) {
                        boton.classList.add('favorito');
                        boton.setAttribute('aria-pressed', 'true');
                    } else {
                        boton.classList.remove('favorito');
                        boton.setAttribute('aria-pressed', 'false');
                    }
                };
                
                actualizarEstado();

                boton.onclick = function() {
                    let favoritos = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                    const indice = favoritos.findIndex(f => f.id === datosPokemon.id);

                    if (indice === -1) {
                        const nuevoFavorito = {
                            id: datosPokemon.id,
                            nombre: datosPokemon.name.toUpperCase(),
                            imagen: datosPokemon.sprites.front_default,
                            tipos: datosPokemon.types.map(t => t.type.name.toUpperCase()),
                            habilidades: datosPokemon.abilities.map(a =>
                                a.is_hidden
                                ? (a.ability.name.charAt(0).toUpperCase() + a.ability.name.slice(1)) + ' (Oculta)'
                                : (a.ability.name.charAt(0).toUpperCase() + a.ability.name.slice(1))
                            )
                        };
                        favoritos.push(nuevoFavorito);
                    } else {
                        favoritos.splice(indice, 1);
                    }

                    ALMACENAMIENTO_LOCAL.guardarFavoritos(favoritos);
                    actualizarEstado();
                };
            },

            mostrarEvolucion: (datosPokemon, datosEvolucion, sprites) => {
                if (!referencias.secuenciaEvolucion) return;

                let htmlEvolucion = "<span>No disponible.</span>";
                
                if (datosEvolucion) {
                    const cadena = datosEvolucion.chain;
                    const nombreBase = cadena.species.name;
                    const hijas = cadena.evolves_to || [];
                    
                    if (hijas.length === 1) {
                        const nombres = [nombreBase];
                        let actual = hijas[0];
                        while(actual) {
                            nombres.push(actual.species.name);
                            if (!actual.evolves_to || actual.evolves_to.length === 0) break;
                            if (actual.evolves_to.length === 1) {
                                actual = actual.evolves_to[0];
                            } else {
                                break;
                            }
                        }
                        
                        htmlEvolucion = `<div class="evo-contenedor-linear">`;
                        for (let i = 0; i < nombres.length; i++) {
                            const nombre = nombres[i];
                            const esSeleccionado = nombre.toLowerCase() === datosPokemon.name.toLowerCase();
                            htmlEvolucion += `
                                <div class="evo-fase evo-interactiva${esSeleccionado ? " evo-actual" : ""}" data-evo-nombre="${nombre.toLowerCase()}" style="text-align:center;">
                                    ${sprites[nombre] ? `<img src="${sprites[nombre]}" alt="${nombre}" class="evo-img">` : ""}
                                    <div class="evo-nombre">${nombre.toUpperCase()}</div>
                                </div>
                            `;
                            if (i < nombres.length - 1) {
                                htmlEvolucion += `<span class="evo-arrow">➔</span>`;
                            }
                        }
                        htmlEvolucion += `</div>`;
                    } else if (hijas.length > 1) {
                        const esSeleccionadoBase = nombreBase.toLowerCase() === datosPokemon.name.toLowerCase();
                        htmlEvolucion = `<div class="evo-contenedor-horizontal">
                                <div class="evo-base">
                                    <div class="evo-fase evo-interactiva${esSeleccionadoBase ? " evo-actual" : ""}" data-evo-nombre="${nombreBase.toLowerCase()}">
                                        ${sprites[nombreBase] ? `<img src="${sprites[nombreBase]}" class="evo-img">` : ""}
                                        <div class="evo-nombre">${nombreBase.toUpperCase()}</div>
                                    </div>
                                </div>
                                <div class="evo-flecha">➔</div>
                                <div class="evo-hijas-horizontal">`;

                        for (let i = 0; i < hijas.length; i++) {
                            const hijo = hijas[i];
                            const nombreHijo = hijo.species.name;
                            const esSeleccionadoHijo = nombreHijo.toLowerCase() === datosPokemon.name.toLowerCase();
                            htmlEvolucion += `
                                <div class="evo-fase evo-interactiva${esSeleccionadoHijo ? " evo-actual" : ""}" data-evo-nombre="${nombreHijo.toLowerCase()}">
                                    ${sprites[nombreHijo] ? `<img src="${sprites[nombreHijo]}" class="evo-img">` : ""}
                                    <div class="evo-nombre">${nombreHijo.toUpperCase()}</div>
                                </div>
                            `;
                        }

                        htmlEvolucion += `
                                </div>
                            </div>
                        `;
                    } else {
                        const esSeleccionado = nombreBase.toLowerCase() === datosPokemon.name.toLowerCase();
                        htmlEvolucion = `
                            <div style="display: flex; justify-content: center;">
                                <div class="evo-fase evo-interactiva${esSeleccionado ? " evo-actual" : ""}" data-evo-nombre="${nombreBase.toLowerCase()}">
                                    ${sprites[nombreBase] ? `<img src="${sprites[nombreBase]}" alt="${nombreBase}" class="evo-img">` : ""}
                                    <div class="evo-nombre">${nombreBase.toUpperCase()}</div>
                                </div>
                            </div>
                        `;
                    }
                }
                
                referencias.secuenciaEvolucion.innerHTML = htmlEvolucion;

                const elementos = referencias.secuenciaEvolucion.querySelectorAll('.evo-interactiva:not(.evo-actual)');
                for (let i = 0; i < elementos.length; i++) {
                    elementos[i].addEventListener('click', function() {
                        const nombre = this.getAttribute('data-evo-nombre');
                        if (referencias.consultaBusqueda) {
                            referencias.consultaBusqueda.value = nombre;
                        }
                        if (referencias.metodoBusqueda) {
                            referencias.metodoBusqueda.value = "pokemon";
                        }
                        manejadores.ejecutarBusqueda();
                    });
                }
            }
        };

        const renderizadorHabilidad = {
            mostrar: (datosHabilidad, pokemones) => {
                let efecto = datosHabilidad.effect_entries.find(e => e.language.name === "es")?.effect
                          || datosHabilidad.effect_entries.find(e => e.language.name === "en")?.effect
                          || "Sin descripción.";
                const nombre = datosHabilidad.name.replace(/-/g, " ").toUpperCase();
                const idStr = "#" + datosHabilidad.id;
                
                utilidades.ocultarPaneles();
                if (referencias.visualizacionHabilidad) referencias.visualizacionHabilidad.style.display = "block";
                
                if (referencias.tituloCaracteristica) referencias.tituloCaracteristica.textContent = nombre;
                if (referencias.idCaracteristica) referencias.idCaracteristica.textContent = idStr;
                if (referencias.efectoCaracteristica) referencias.efectoCaracteristica.textContent = efecto;
                if (referencias.tituloGridCaracteristica) referencias.tituloGridCaracteristica.textContent = `POKÉMON CON ESTA HABILIDAD (${pokemones.length})`;
                if (referencias.gridCaracteristica) referencias.gridCaracteristica.innerHTML = pokemones.join("");

                const tarjetas = referencias.gridCaracteristica ? referencias.gridCaracteristica.querySelectorAll(".hab-poke-tarjeta") : [];
                for (let i = 0; i < tarjetas.length; i++) {
                    tarjetas[i].addEventListener("click", function() {
                        let nombre = this.getAttribute("data-nombre-poke");
                        if (referencias.consultaBusqueda) {
                            referencias.consultaBusqueda.value = nombre;
                        }
                        if (referencias.metodoBusqueda) {
                            referencias.metodoBusqueda.value = "pokemon";
                        }
                        manejadores.ejecutarBusqueda();
                    });
                }
            }
        };

        const manejadores = {
            ejecutarBusqueda: async () => {
                const modo = referencias.metodoBusqueda ? referencias.metodoBusqueda.value : "pokemon";
                const termino = referencias.consultaBusqueda ? referencias.consultaBusqueda.value.trim().toLowerCase() : "";

                if (!termino) {
                    utilidades.mostrarError("ERROR: POKÉMON NO ENCONTRADO");
                    return;
                }

                utilidades.mostrarCarga();

                try {
                    if (modo === "pokemon") {
                        let resultadoCache = ALMACENAMIENTO_LOCAL.buscarEnCache(termino);
                        let datosPokemon;
                        
                        if (resultadoCache) {
                            datosPokemon = resultadoCache.datos;
                            estadoBusqueda.desdeCache = resultadoCache.desdeCache;
                        } else {
                            datosPokemon = await CLIENTE_API.obtenerPokemon(termino);
                            if (datosPokemon) {
                                ALMACENAMIENTO_LOCAL.guardarEnCache(datosPokemon);
                            }
                            estadoBusqueda.desdeCache = false;
                        }

                        if (!datosPokemon) {
                            utilidades.mostrarError("ERROR: POKÉMON NO ENCONTRADO");
                            return;
                        }

                        const datosEspecie = await CLIENTE_API.obtenerEspecie(datosPokemon.species.url);
                        
                        let datosEvolucion = null;
                        let sprites = {};
                        
                        if (datosEspecie && datosEspecie.evolution_chain?.url) {
                            datosEvolucion = await CLIENTE_API.obtenerCadenaEvolucion(datosEspecie.evolution_chain.url);
                            
                            if (datosEvolucion) {
                                const cadena = datosEvolucion.chain;
                                const nombreBase = cadena.species.name;
                                const hijas = cadena.evolves_to || [];
                                const todosNombres = [nombreBase];

                                for (let i = 0; i < hijas.length; i++) {
                                    const hijo = hijas[i];
                                    todosNombres.push(hijo.species.name);
                                    if (hijo.evolves_to && hijo.evolves_to.length > 0) {
                                        for (let j = 0; j < hijo.evolves_to.length; j++) {
                                            todosNombres.push(hijo.evolves_to[j].species.name);
                                        }
                                    }
                                }

                                const promesas = [];
                                for (let i = 0; i < todosNombres.length; i++) {
                                    promesas.push((async () => {
                                        try {
                                            const data = await CLIENTE_API.obtenerPokemon(todosNombres[i]);
                                            if (data) {
                                                sprites[todosNombres[i]] = data.sprites.front_default || "";
                                            }
                                        } catch {
                                            sprites[todosNombres[i]] = "";
                                        }
                                    })());
                                }
                                await Promise.all(promesas);
                            }
                        }

                        ALMACENAMIENTO_LOCAL.guardarHistorico(datosPokemon);
                        renderizadorPokemon.mostrar(datosPokemon, datosEspecie, datosEvolucion, sprites, estadoBusqueda.desdeCache);
                        
                    } else if (modo === "habilidad") {
                        const datosHabilidad = await CLIENTE_API.obtenerHabilidad(termino);
                        if (!datosHabilidad) {
                            utilidades.mostrarError("ERROR: HABILIDAD NO ENCONTRADA");
                            return;
                        }
                        
                        const arregloPokemones = datosHabilidad.pokemon;
                        const pokemonesHtml = await Promise.all(arregloPokemones.map(async infoPokemon => {
                            let numeroPokemon = infoPokemon.pokemon.url.split("/").filter(Boolean).pop();
                            let urlImagen = "";
                            try {
                                const datosPokemon = await CLIENTE_API.obtenerPokemon(numeroPokemon);
                                if (datosPokemon) {
                                    urlImagen = datosPokemon.sprites.front_default || "";
                                }
                            } catch {}
                            return `
                                <div class="hab-poke-tarjeta" data-nombre-poke="${infoPokemon.pokemon.name}">
                                    <img class="hab-poke-img" src="${urlImagen}" alt="${infoPokemon.pokemon.name}">
                                    <div class="hab-poke-nombre">
                                      ${infoPokemon.pokemon.name.replace(/-/g," ").toUpperCase()}
                                      ${infoPokemon.is_hidden ? '<span class="hab-oculta-texto"> (oculta)</span>' : ''}
                                    </div>
                                </div>
                            `;
                        }));

                        renderizadorHabilidad.mostrar(datosHabilidad, pokemonesHtml);
                    }
                } catch (e) {
                    utilidades.mostrarError("ERROR: POKÉMON NO ENCONTRADO");
                }
            },

            manejarEnter: (e) => {
                if (e.key === 'Enter') manejadores.ejecutarBusqueda();
            }
        };

        return {
            iniciar: () => {
                ALMACENAMIENTO_LOCAL.limpiarCacheExpirado();
                
                if (referencias.ejecutarBusqueda) {
                    referencias.ejecutarBusqueda.addEventListener('click', manejadores.ejecutarBusqueda);
                }
                
                if (referencias.consultaBusqueda) {
                    referencias.consultaBusqueda.addEventListener('keydown', manejadores.manejarEnter);
                }

                try {
                    const busquedaDesdeHistorico = localStorage.getItem('busqueda_desde_historico');
                    if (busquedaDesdeHistorico && referencias.consultaBusqueda && referencias.metodoBusqueda) {
                        referencias.consultaBusqueda.value = busquedaDesdeHistorico;
                        referencias.metodoBusqueda.value = "pokemon";
                        localStorage.removeItem('busqueda_desde_historico');
                        manejadores.ejecutarBusqueda();
                    }
                } catch {}
            }
        };

    })();

    const APLICACION_VS = (() => {
        const referencias = {
            botonBuscarUno: document.getElementById('boton-buscar-uno'),
            botonBuscarDos: document.getElementById('boton-buscar-dos'),
            entradaPokemonUno: document.getElementById('pokemon-uno'),
            entradaPokemonDos: document.getElementById('pokemon-dos'),
            marcadorTarjetaUno: document.getElementById('tarjeta-uno'),
            marcadorTarjetaDos: document.getElementById('tarjeta-dos'),
            
            resultadoCombate: document.getElementById('resultado-combate'),
            tarjetaResultadoUno: document.getElementById('tarjeta-resultado-uno'),
            tarjetaResultadoDos: document.getElementById('tarjeta-resultado-dos'),
            rectanguloSuperpuesto: document.querySelector('.rectangulo-superpuesto'),
            
            ventajasTipo: document.getElementById('ventajas-tipo'),
            comparacionEstadisticas: document.getElementById('comparacion-estadisticas'),
            calculoPuntuacion: document.getElementById('calculo-puntuacion')
        };

        let cacheTipos = {};

        const utilidades = {
            limpiarResultados: () => {
                if (referencias.resultadoCombate) referencias.resultadoCombate.style.display = 'none';
                if (referencias.tarjetaResultadoUno) {
                    referencias.tarjetaResultadoUno.innerHTML = '';
                    referencias.tarjetaResultadoUno.__datosPokemon = null;
                }
                if (referencias.tarjetaResultadoDos) {
                    referencias.tarjetaResultadoDos.innerHTML = '';
                    referencias.tarjetaResultadoDos.__datosPokemon = null;
                }
                if (referencias.tarjetaResultadoUno) referencias.tarjetaResultadoUno.classList.remove('winner');
                if (referencias.tarjetaResultadoDos) referencias.tarjetaResultadoDos.classList.remove('winner');
                if (referencias.rectanguloSuperpuesto) {
                    referencias.rectanguloSuperpuesto.classList.remove('active');
                    referencias.rectanguloSuperpuesto.onclick = null;
                }
            }
        };

        const calculadora = {
            multiplicadorTipo: async (tiposAtacante, tiposDefensor) => {
                let multiplicador = 1;
                for (let i = 0; i < tiposAtacante.length; i++) {
                    const tipo = tiposAtacante[i];
                    const datosTipo = cacheTipos[tipo.toLowerCase()] || await CLIENTE_API.obtenerDatosTipo(tipo.toLowerCase());
                    if (!datosTipo) continue;
                    const relaciones = datosTipo.damage_relations;
                    for (let j = 0; j < tiposDefensor.length; j++) {
                        const tipoDef = tiposDefensor[j].toLowerCase();
                        if (relaciones.double_damage_to.some(x => x.name === tipoDef)) multiplicador *= 2;
                        if (relaciones.half_damage_to.some(x => x.name === tipoDef)) multiplicador *= 0.5;
                        if (relaciones.no_damage_to.some(x => x.name === tipoDef)) multiplicador *= 0;
                    }
                    if (!cacheTipos[tipo.toLowerCase()]) cacheTipos[tipo.toLowerCase()] = datosTipo;
                }
                return multiplicador;
            },
            
            sumarEstadisticas: (datosPokemon) => {
                return (datosPokemon.stats || []).reduce((total, stat) => total + (stat.base_stat || 0), 0);
            }
        };

        const renderizadorTarjeta = {
            mostrar: (elemento, datosPokemon, desdeCache) => {
                if (!elemento) return;
                const imagen = datosPokemon.sprites && datosPokemon.sprites.front_default ? datosPokemon.sprites.front_default : '';
                const tipos = (datosPokemon.types || []).map(t => t.type.name.toUpperCase());
                const id = datosPokemon.id;
                const nombre = (datosPokemon.name || '').toUpperCase();
                // determine if this pokemon is already in favorites
                const favoritosActuales = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                const esFavorito = favoritosActuales.some(f => f.id === id);

                elemento.innerHTML = `
                    <div class="card-content">
                        <div class="vs-card-badge ${desdeCache ? 'cache' : 'api'}">${desdeCache ? 'DESDE CACHÉ' : 'DESDE API'}</div>
                        <img class="vs-card-image" src="${imagen}" alt="${nombre}">
                        <div class="vs-card-name">#${id} ${nombre}</div>
                        <div class="vs-card-types">
                            ${tipos.map(t => `<div class="vs-card-type">${t}</div>`).join('')}
                        </div>
                        <div class="vs-card-heart-container">
                            <button class="corazon-emoji vs-fav-btn ${esFavorito ? 'favorito' : ''}" data-id="${id}" title="${esFavorito ? 'Quitar de favoritos' : 'Agregar a favoritos'}" aria-pressed="${esFavorito ? 'true' : 'false'}">❤️</button>
                        </div>
                    </div>
                `;

                // attach favorite handler for VS card
                const botonFav = elemento.querySelector('.vs-fav-btn');
                if (botonFav) {
                    botonFav.addEventListener('click', function (ev) {
                        ev.stopPropagation();
                        const pid = parseInt(this.getAttribute('data-id'));
                        let favs = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                        const idx = favs.findIndex(f => f.id === pid);

                        if (idx === -1) {
                            // add to favorites (use datosPokemon info)
                            favs.push({
                                id: datosPokemon.id,
                                nombre: datosPokemon.name.toUpperCase(),
                                imagen: datosPokemon.sprites.front_default,
                                tipos: datosPokemon.types.map(t => t.type.name.toUpperCase()),
                                habilidades: datosPokemon.abilities ? datosPokemon.abilities.map(a => a.ability.name) : []
                            });
                            this.classList.add('favorito');
                            this.setAttribute('aria-pressed', 'true');
                            this.title = 'Quitar de favoritos';
                        } else {
                            favs.splice(idx, 1);
                            this.classList.remove('favorito');
                            this.setAttribute('aria-pressed', 'false');
                            this.title = 'Agregar a favoritos';
                        }

                        ALMACENAMIENTO_LOCAL.guardarFavoritos(favs);
                        try { window.dispatchEvent(new Event('storage')); } catch(e){}
                    });
                }

                manejadoresVS.actualizarEstado();
                elemento.__datosPokemon = datosPokemon;
                elemento.__desdeCache = desdeCache;
            },

            mostrarResultado: (elemento, datosPokemon, puntaje/*, desdeCache = false */) => {
                if (!elemento) return;
                const imagen = datosPokemon.sprites && datosPokemon.sprites.front_default ? datosPokemon.sprites.front_default : '';
                const tipos = (datosPokemon.types || []).map(t => t.type.name.toUpperCase());
                const nombre = (datosPokemon.name || '').toUpperCase();
                elemento.innerHTML = `
                        <div class="card-content" style="position: relative; width: 100%; display: flex; flex-direction: column; align-items: center;">
                            <img class="vs-card-image" src="${imagen}" alt="${nombre}">
                            <div class="vs-card-name">${nombre}</div>
                            <div class="vs-card-types">
                                ${tipos.map(t => `<div class="vs-card-type">${t}</div>`).join('')}
                            </div>
                            <div class="card-dashed">--------</div>
                            <div class="vs-card-score">${puntaje.toFixed(1)} pts</div>
                            <div class="vs-card-heart">❤</div>
                        </div>
                    `;
            }
        };

        const renderizadorComparacion = {
            mostrar: (pokemon1, pokemon2) => {
                const stats = ['hp','attack','defense','special-attack','special-defense','speed'];
                const labels = {
                    'hp': 'HP',
                    'attack': 'ATK',
                    'defense': 'DEF',
                    'special-attack': 'SP.ATK',
                    'special-defense': 'SP.DEF',
                    'speed': 'SPD'
                };
                
                if (referencias.comparacionEstadisticas) referencias.comparacionEstadisticas.innerHTML = '';
                
                for (let i = 0; i < stats.length; i++) {
                    const statKey = stats[i];
                    const stat1 = (pokemon1.stats.find(s => s.stat.name === statKey)?.base_stat) || 0;
                    const stat2 = (pokemon2.stats.find(s => s.stat.name === statKey)?.base_stat) || 0;

                    const llenadoIzquierda = Math.min(50, Math.round((stat1 / 100) * 50));
                    const llenadoDerecha = Math.min(50, Math.round((stat2 / 100) * 50));
                    
                    const fila = document.createElement('div');
                    fila.className = 'stat-row';
                    fila.innerHTML = `
                        <div class="stat-num ${stat1 > stat2 ? 'higher' : ''}">${stat1}</div>
                        <div class="stat-bar-outer central-bar">
                            <div class="fill-left" style="width:${llenadoIzquierda}%;"></div>
                            <div class="fill-right" style="width:${llenadoDerecha}%;"></div>
                            <div class="center-label">${labels[statKey] || statKey.toUpperCase()}</div>
                        </div>
                        <div class="stat-num ${stat2 > stat1 ? 'higher' : ''}">${stat2}</div>
                    `;
                    if (referencias.comparacionEstadisticas) referencias.comparacionEstadisticas.appendChild(fila);
                }
            },

            mostrarPuntaje: (pokemon1, pokemon2, multiplicador1, multiplicador2, puntaje1, puntaje2) => {
                if (!referencias.calculoPuntuacion) return;
                const nombre1 = pokemon1.name.toLowerCase();
                const nombre2 = pokemon2.name.toLowerCase();
                referencias.calculoPuntuacion.innerHTML = `
                    <pre style="white-space:pre-wrap;font-family:inherit;text-align:left;">
<strong>Stats Base Total:</strong> ${nombre1}: ${calculadora.sumarEstadisticas(pokemon1)} | ${nombre2}: ${calculadora.sumarEstadisticas(pokemon2)}
<strong>Multiplicador de Tipo:</strong> ${nombre1}: x${multiplicador1.toFixed(2)} | ${nombre2}: x${multiplicador2.toFixed(2)}
<strong>Puntaje Final:</strong> ${nombre1}: ${puntaje1.toFixed(1)} | ${nombre2}: ${puntaje2.toFixed(1)}
                    </pre>
                `;
            },

            mostrarVentajas: async (pokemon1, pokemon2, multiplicador1, multiplicador2) => {
                if (!referencias.ventajasTipo) return;
                referencias.ventajasTipo.innerHTML = '<p>⚡ VENTAJAS DE TIPO</p><div class="adv-divider"></div>';

                const crearResumen = async (tiposAtacante, tiposDefensor) => {
                    for (let i = 0; i < tiposAtacante.length; i++) {
                        const tipo = tiposAtacante[i];
                        const datosTipo = cacheTipos[tipo] || await CLIENTE_API.obtenerDatosTipo(tipo);
                        if (!datosTipo) continue;
                        const relaciones = datosTipo.damage_relations;
                        for (let j = 0; j < tiposDefensor.length; j++) {
                            const tipoDef = tiposDefensor[j];
                            if (relaciones.double_damage_to.some(x => x.name === tipoDef)) return `${tipo} es súper efectivo contra ${tipoDef}`;
                            if (relaciones.half_damage_to.some(x => x.name === tipoDef)) return `${tipo} es poco efectivo contra ${tipoDef}`;
                            if (relaciones.no_damage_to.some(x => x.name === tipoDef)) return `${tipo} no es efectivo contra ${tipoDef}`;
                        }
                    }
                    return "Efecto neutro";
                };

                const caja1 = document.createElement('div');
                caja1.className = 'adv-box ' + (multiplicador1>1 ? 'double' : (multiplicador1<1 ? 'half' : 'neutral'));
                caja1.innerHTML = `
                    <div class="adv-header">${pokemon1.name.toLowerCase()} vs ${pokemon2.name.toLowerCase()}: <span class="adv-mult">x${multiplicador1.toFixed(2)}</span></div>
                    <div class="adv-body"><div class="adv-line">Cargando...</div></div>
                `;
                
                const caja2 = document.createElement('div');
                caja2.className = 'adv-box ' + (multiplicador2>1 ? 'double' : (multiplicador2<1 ? 'half' : 'neutral'));
                caja2.innerHTML = `
                    <div class="adv-header">${pokemon2.name.toLowerCase()} vs ${pokemon1.name.toLowerCase()}: <span class="adv-mult">x${multiplicador2.toFixed(2)}</span></div>
                    <div class="adv-body"><div class="adv-line">Cargando...</div></div>
                `;
                
                referencias.ventajasTipo.appendChild(caja1);
                referencias.ventajasTipo.appendChild(caja2);

                try {
                    const frase1 = await crearResumen(
                        (pokemon1.types || []).map(t => t.type.name.toLowerCase()),
                        (pokemon2.types || []).map(t => t.type.name.toLowerCase())
                    );
                    const frase2 = await crearResumen(
                        (pokemon2.types || []).map(t => t.type.name.toLowerCase()),
                        (pokemon1.types || []).map(t => t.type.name.toLowerCase())
                    );
                    
                    caja1.querySelector('.adv-line').textContent = frase1;
                    caja2.querySelector('.adv-line').textContent = frase2;
                    // marcar visualmente la caja con mayor multiplicador
                    if (multiplicador1 > multiplicador2) {
                        caja1.classList.add('adv-winner');
                    } else if (multiplicador2 > multiplicador1) {
                        caja2.classList.add('adv-winner');
                    }
                } catch {}
            }
        };

        const manejadoresVS = {
            buscarPokemon: async (entrada, tarjeta) => {
                const termino = entrada.value.trim();
                if (!termino) return;

                utilidades.limpiarResultados();
                tarjeta.innerHTML = '<div class="card-content" style="align-items:center;justify-content:center;font-size:14px;">Cargando...</div>';
                
                try {
                    let resultadoCache = ALMACENAMIENTO_LOCAL.buscarEnCache(termino);
                    let datosPokemon;
                    let desdeCache = false;
                    
                    if (resultadoCache) {
                        datosPokemon = resultadoCache.datos;
                        desdeCache = resultadoCache.desdeCache;
                    } else {
                        datosPokemon = await CLIENTE_API.obtenerPokemon(termino);
                        if (datosPokemon) {
                            ALMACENAMIENTO_LOCAL.guardarEnCache(datosPokemon);
                        }
                        desdeCache = false;
                    }

                    if (!datosPokemon) throw new Error('notfound');
                    
                    ALMACENAMIENTO_LOCAL.guardarHistorico(datosPokemon);
                    renderizadorTarjeta.mostrar(tarjeta, datosPokemon, desdeCache);
                } catch {
                    tarjeta.innerHTML = '<div class="card-content" style="align-items:center;justify-content:center;font-size:14px;color:#900;">No encontrado</div>';
                    manejadoresVS.actualizarEstado();
                }
            },

            actualizarEstado: () => {
                const existe1 = referencias.marcadorTarjetaUno && referencias.marcadorTarjetaUno.querySelector('.card-content');
                const existe2 = referencias.marcadorTarjetaDos && referencias.marcadorTarjetaDos.querySelector('.card-content');
                
                if (existe1 && existe2) {
                    if (referencias.rectanguloSuperpuesto) {
                        referencias.rectanguloSuperpuesto.classList.add('active');
                        referencias.rectanguloSuperpuesto.onclick = manejadoresVS.ejecutarBatalla;
                    }
                } else {
                    if (referencias.rectanguloSuperpuesto) {
                        referencias.rectanguloSuperpuesto.classList.remove('active');
                        referencias.rectanguloSuperpuesto.onclick = null;
                    }
                }
            },

            ejecutarBatalla: async () => {
                if (!referencias.rectanguloSuperpuesto || !referencias.rectanguloSuperpuesto.classList.contains('active')) return;

                const pokemon1 = referencias.marcadorTarjetaUno.__datosPokemon;
                const pokemon2 = referencias.marcadorTarjetaDos.__datosPokemon;
                
                if (!pokemon1 || !pokemon2) return;

                const tiposAtaque1 = (pokemon1.types || []).map(t => t.type.name.toLowerCase());
                const tiposAtaque2 = (pokemon2.types || []).map(t => t.type.name.toLowerCase());
                
                const multiplicador1 = await calculadora.multiplicadorTipo(tiposAtaque1, tiposAtaque2);
                const multiplicador2 = await calculadora.multiplicadorTipo(tiposAtaque2, tiposAtaque1);

                const base1 = calculadora.sumarEstadisticas(pokemon1);
                const base2 = calculadora.sumarEstadisticas(pokemon2);
                const puntaje1 = base1 * multiplicador1;
                const puntaje2 = base2 * multiplicador2;

                const desdeCache1 = referencias.marcadorTarjetaUno.__desdeCache || false;
                const desdeCache2 = referencias.marcadorTarjetaDos.__desdeCache || false;

                renderizadorTarjeta.mostrarResultado(referencias.tarjetaResultadoUno, pokemon1, puntaje1, desdeCache1);
                renderizadorTarjeta.mostrarResultado(referencias.tarjetaResultadoDos, pokemon2, puntaje2, desdeCache2);

                try {
                    referencias.tarjetaResultadoUno.classList.remove('winner');
                    referencias.tarjetaResultadoDos.classList.remove('winner');
                    
                    if (puntaje1 > puntaje2) {
                        referencias.tarjetaResultadoUno.classList.add('winner');
                        const insignia = document.createElement('div');
                        insignia.className = 'winner-badge';
                        insignia.textContent = '🏆 GANADOR';
                        referencias.tarjetaResultadoUno.appendChild(insignia);
                    } else if (puntaje2 > puntaje1) {
                        referencias.tarjetaResultadoDos.classList.add('winner');
                        const insignia = document.createElement('div');
                        insignia.className = 'winner-badge';
                        insignia.textContent = '🏆 GANADOR';
                        referencias.tarjetaResultadoDos.appendChild(insignia);
                    }
                } catch {}

                await renderizadorComparacion.mostrarVentajas(pokemon1, pokemon2, multiplicador1, multiplicador2);
                renderizadorComparacion.mostrar(pokemon1, pokemon2);
                renderizadorComparacion.mostrarPuntaje(pokemon1, pokemon2, multiplicador1, multiplicador2, puntaje1, puntaje2);

                if (referencias.resultadoCombate) referencias.resultadoCombate.style.display = '';
            },

            manejarEnter: (entrada, boton) => {
                return (e) => { 
                    if (e.key === 'Enter') boton.click(); 
                };
            }
        };

        return {
            iniciar: () => {
                ALMACENAMIENTO_LOCAL.limpiarCacheExpirado();
                
                if (referencias.botonBuscarUno && referencias.entradaPokemonUno && referencias.marcadorTarjetaUno) {
                    referencias.botonBuscarUno.addEventListener('click', () => manejadoresVS.buscarPokemon(referencias.entradaPokemonUno, referencias.marcadorTarjetaUno));
                    referencias.entradaPokemonUno.addEventListener('keydown', manejadoresVS.manejarEnter(referencias.entradaPokemonUno, referencias.botonBuscarUno));
                }
                
                if (referencias.botonBuscarDos && referencias.entradaPokemonDos && referencias.marcadorTarjetaDos) {
                    referencias.botonBuscarDos.addEventListener('click', () => manejadoresVS.buscarPokemon(referencias.entradaPokemonDos, referencias.marcadorTarjetaDos));
                    referencias.entradaPokemonDos.addEventListener('keydown', manejadoresVS.manejarEnter(referencias.entradaPokemonDos, referencias.botonBuscarDos));
                }
            }
        };
    })();

    const APLICACION_HISTORICO = (() => {
        const referencias = {
            contenedorLista: document.getElementById("lista-historico"),
            botonLimpiar: document.getElementById("boton-limpiar-historico")
        };

        let estado = {
            historico: [],
            favoritos: []
        };

        const plantillas = {
            vacio: () => `
                <div class="empty-placeholder">
                    <div class="empty-icon">📜</div>
                    <div class="empty-title">NO HAY POKÉMONES EN EL HISTÓRICO</div>
                    <div class="empty-subtext">Busca un pokémon para agregarlo aquí</div>
                </div>
            `,
            
            tarjeta: (pokemon, esFavorito) => {
                const nombreFormateado = (pokemon.nombre || '').toLowerCase().replace(/\s+/g,'-');
                const tipos = pokemon.tipos || [];
                
                return `
                <div class="historico-tarjeta" data-id="${pokemon.id}" data-nombre="${nombreFormateado}">
                    <div class="historico-img">
                        <img src="${pokemon.imagen}" alt="${pokemon.nombre}">
                    </div>
                    <div class="historico-info">
                        <div>
                            <span class="historico-numero">#${pokemon.id}</span>
                            <span class="historico-nombre">${pokemon.nombre}</span>
                        </div>
                        <div class="historico-habilidades">
                            ${tipos.map(t => `<span class="badge-tipo">${t}</span>`).join(' ')}
                        </div>
                    </div>
                    <button class="btn-favorito corazon-emoji${esFavorito ? ' favorito' : ''}" aria-pressed="${esFavorito ? 'true' : 'false'}" title="${esFavorito ? "Quitar de favoritos" : "Agregar a favoritos"}">❤️</button>
                    <button class="btn-borrar" title="Quitar del histórico">🗑️</button>
                </div>
                `;
            }
        };

        const utilidades = {
            cargarEstado: () => {
                estado.historico = ALMACENAMIENTO_LOCAL.obtenerHistorico();
                estado.favoritos = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
            },
            
            mostrarVacio: () => {
                if (referencias.contenedorLista) referencias.contenedorLista.innerHTML = plantillas.vacio();
            },
            
            actualizarVista: () => {
                utilidades.cargarEstado();
                
                if (estado.historico.length === 0) {
                    utilidades.mostrarVacio();
                    return;
                }
                
                const historicoReverso = estado.historico.slice().reverse();
                let html = '';
                
                for (let i = 0; i < historicoReverso.length; i++) {
                    const pokemon = historicoReverso[i];
                    const esFavorito = estado.favoritos.some(f => f.id === pokemon.id);
                    html += plantillas.tarjeta(pokemon, esFavorito);
                }
                
                if (referencias.contenedorLista) referencias.contenedorLista.innerHTML = html;
                manejadoresHistorico.asignarEventos();
            }
        };

        const manejadoresHistorico = {
            asignarEventos: () => {
                const botonesBorrar = document.querySelectorAll('.btn-borrar');
                for (let i = 0; i < botonesBorrar.length; i++) {
                    botonesBorrar[i].onclick = manejadoresHistorico.borrarTarjeta;
                }
                
                const botonesFavorito = document.querySelectorAll('.btn-favorito');
                for (let i = 0; i < botonesFavorito.length; i++) {
                    botonesFavorito[i].onclick = manejadoresHistorico.manejarFavorito;
                }
                
                const tarjetas = document.querySelectorAll('.historico-tarjeta');
                for (let i = 0; i < tarjetas.length; i++) {
                    tarjetas[i].onclick = manejadoresHistorico.seleccionarTarjeta;
                }
            },
            
            limpiarTodo: () => {
                if (confirm("¿Seguro que deseas borrar todo el histórico?")) {
                    ALMACENAMIENTO_LOCAL.limpiarHistorico();
                    utilidades.actualizarVista();
                }
            },
            
            borrarTarjeta: (e) => {
                const elemento = e.target.closest('.historico-tarjeta');
                const id = parseInt(elemento.dataset.id);
                const nuevoHistorico = estado.historico.filter(p => p.id !== id);
                localStorage.setItem('registro_historico', JSON.stringify(nuevoHistorico));
                utilidades.actualizarVista();
            },
            
            manejarFavorito: (e) => {
                e.stopPropagation();
                const elemento = e.target.closest('.historico-tarjeta');
                const id = parseInt(elemento.dataset.id);
                const pokemon = estado.historico.find(p => p.id === id);
                let favoritos = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                const indice = favoritos.findIndex(f => f.id === id);
                
                if (indice === -1) {
                    favoritos.push({
                        id: pokemon.id,
                        nombre: pokemon.nombre,
                        imagen: pokemon.imagen,
                        tipos: pokemon.tipos || [],
                        habilidades: pokemon.habilidades || []
                    });
                } else {
                    favoritos.splice(indice, 1);
                }
                
                ALMACENAMIENTO_LOCAL.guardarFavoritos(favoritos);
                utilidades.actualizarVista();
            },
            
            seleccionarTarjeta: (e) => {
                if (e.target.closest('.btn-favorito') || e.target.closest('.btn-borrar')) return;
                
                const tarjeta = e.currentTarget;
                const nombre = tarjeta.getAttribute('data-nombre') || tarjeta.dataset.id;
                localStorage.setItem('busqueda_desde_historico', nombre);
                window.location.href = 'index.html';
            }
        };

        return {
            iniciar: () => {
                if (referencias.botonLimpiar) {
                    referencias.botonLimpiar.addEventListener("click", manejadoresHistorico.limpiarTodo);
                }
                
                utilidades.actualizarVista();
                
                window.addEventListener('storage', function(e) {
                    if (e.key === 'registro_historico' || e.key === 'lista_favoritos') {
                        utilidades.actualizarVista();
                    }
                });
            }
        };
    })();

    const APLICACION_FAVORITOS = (() => {
        const referencias = {
            contenedorLista: document.getElementById("contenido-favoritos") || document.querySelector('.contenedor-lista-favoritos'),
            botonLimpiar: document.getElementById("boton-vaciar-favoritos")
        };

        const plantillas = {
            vacio: () => `
                <div class="empty-placeholder">
                    <div class="empty-icon">❤️</div>
                    <div class="empty-title">NO TIENES POKÉMONES FAVORITOS</div>
                    <div class="empty-subtext">Busca un pokémon y márcalo como favorito</div>
                </div>
            `,
            
            tarjeta: (favorito) => {
                const nombreFormateado = (favorito.nombre || '').toLowerCase().replace(/\s+/g, '-');
                const tipos = favorito.tipos || [];
                
                return `
                <div class="historico-tarjeta" data-id="${favorito.id}" data-nombre="${nombreFormateado}">
                    <div class="historico-img">
                        <img src="${favorito.imagen || ''}" alt="${favorito.nombre}">
                    </div>
                    <div class="historico-info">
                        <div>
                            <span class="historico-numero">#${favorito.id}</span>
                            <span class="historico-nombre">${favorito.nombre}</span>
                        </div>
                        <div class="historico-habilidades">
                            ${tipos.map(t => `<span class="badge-tipo">${t}</span>`).join(' ')}
                        </div>
                    </div>
                    <button class="btn-borrar" title="Quitar de favoritos">🗑️</button>
                </div>
                `;
            }
        };

        const utilidades = {
            mostrarVacio: () => {
                if (referencias.contenedorLista) referencias.contenedorLista.innerHTML = plantillas.vacio();
                if (referencias.botonLimpiar) referencias.botonLimpiar.style.display = 'none';
            },
            
            actualizarVista: () => {
                const favoritos = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                
                if (favoritos.length === 0) {
                    utilidades.mostrarVacio();
                    return;
                }
                
                if (referencias.botonLimpiar) referencias.botonLimpiar.style.display = 'inline-block';
                
                const listaReversa = favoritos.slice().reverse();
                let html = '';
                
                for (let i = 0; i < listaReversa.length; i++) {
                    html += plantillas.tarjeta(listaReversa[i]);
                }
                
                if (referencias.contenedorLista) referencias.contenedorLista.innerHTML = html;
                manejadoresFavoritos.asignarEventos();
            }
        };

        const manejadoresFavoritos = {
            asignarEventos: () => {
                const botonesBorrar = document.querySelectorAll('.btn-borrar');
                for (let i = 0; i < botonesBorrar.length; i++) {
                    botonesBorrar[i].onclick = manejadoresFavoritos.borrarTarjeta;
                }

                const tarjetas = document.querySelectorAll('.historico-tarjeta');
                for (let i = 0; i < tarjetas.length; i++) {
                    tarjetas[i].onclick = manejadoresFavoritos.seleccionarTarjeta;
                }
            },
            
            limpiarTodo: () => {
                if (confirm('¿Seguro que deseas borrar todos los favoritos?')) {
                    ALMACENAMIENTO_LOCAL.limpiarFavoritos();
                    utilidades.actualizarVista();
                }
            },
            
            borrarTarjeta: (e) => {
                e.stopPropagation();
                const elemento = e.target.closest('.historico-tarjeta');
                const id = parseInt(elemento.dataset.id);
                let favoritos = ALMACENAMIENTO_LOCAL.obtenerFavoritos();
                favoritos = favoritos.filter(p => p.id !== id);
                ALMACENAMIENTO_LOCAL.guardarFavoritos(favoritos);
                utilidades.actualizarVista();
            },
            
            seleccionarTarjeta: (e) => {
                if (e.target.closest('.btn-borrar')) return;
                const tarjeta = e.currentTarget;
                const nombre = tarjeta.getAttribute('data-nombre') || tarjeta.dataset.id;
                localStorage.setItem('busqueda_desde_historico', nombre);
                window.location.href = 'index.html';
            }
        };

        return {
            iniciar: () => {
                if (referencias.botonLimpiar) {
                    referencias.botonLimpiar.addEventListener("click", manejadoresFavoritos.limpiarTodo);
                }
                
                utilidades.actualizarVista();
                
                window.addEventListener('storage', function(e) {
                    if (e.key === 'lista_favoritos') {
                        utilidades.actualizarVista();
                    }
                });
            }
        };
    })();

    const determinarModoAplicacion = () => {
        const rutaActual = window.location.pathname.toLowerCase();
        
        if (rutaActual.includes('vs.html') || document.querySelector('.contenedor-principal .etiqueta-batalla')) {
            return MODO_APLICACION.VS;
        } else if (rutaActual.includes('historico.html') || document.querySelector('#lista-historico')) {
            return MODO_APLICACION.HISTORICO;
        } else if (rutaActual.includes('favoritos.html') || document.querySelector('#contenido-favoritos')) {
            return MODO_APLICACION.FAVORITOS;
        } else {
            return MODO_APLICACION.BUSQUEDA;
        }
    };

    const modoActual = determinarModoAplicacion();

    if (modoActual === MODO_APLICACION.BUSQUEDA) {
        APLICACION_PRINCIPAL.iniciar();
    } else if (modoActual === MODO_APLICACION.VS) {
        APLICACION_VS.iniciar();
    } else if (modoActual === MODO_APLICACION.HISTORICO) {
        APLICACION_HISTORICO.iniciar();
    } else if (modoActual === MODO_APLICACION.FAVORITOS) {
        APLICACION_FAVORITOS.iniciar();
    }

})();