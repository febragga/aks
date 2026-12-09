# Liberações de extremidade

A entidade identifica a barra e a extremidade `start` ou `end`. Fx, Fy, Fz e Mx, My, Mz seguem os eixos locais da barra, independentes da rotação da seção. `fixed` significa transmissão rígida daquele componente, `free` significa liberação e `spring` usa rigidez finita e positiva.

A rótula biaxial libera My e Mz. Presets individuais liberam My, Mz, Fx ou Mx. A edição deixa o apoio nodal independente. Uma liberação do mesmo componente em duas pontas produz uma advertência local. A verificação formal de mecanismos pertence à V0.4.0.

A divisão transfere as liberações já verificadas para as pontas externas e conserva as ligações internas contínuas. Condições legadas incompletas bloqueiam a transferência. [Apoios](SUPPORT_ENGINE.md)
