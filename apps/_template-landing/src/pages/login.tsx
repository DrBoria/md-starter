import React from 'react'
import { Button } from "@md-code/components/button";
import { Form } from "@md-code/components/form";
import { Input } from "@md-code/components/input";
import { Section, TextContainer } from "@md-code/components/containers";
import { PageTitle } from "@md-code/components/typography";
import { useAuthenticate } from '@md/api/graphql';
import { useRouter } from 'next/router';
import { useMutation } from '@apollo/client';
import type { FormEvent } from 'react';

export default function Login() {
    // LOADING
    const router = useRouter();

    const { authenticateMutation } = useAuthenticate({
        identityField: 'email',
        secretField: 'password',
        failureTypename: 'UserAuthenticationWithPasswordFailure',
        successTypename: 'UserAuthenticationWithPasswordSuccess',
        useMutation
    });

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const target = e.target as typeof e.target & {
            email: { value: string };
            password: { value: string };
        };
        const email = target.email.value;
        const password = target.password.value;

        const { data } = await authenticateMutation({
            email,
            password
        });
        // UserAuthenticationWithPasswordSuccess means authentication successfull. If you choose users table - change mitation name
        if (data?.item?.__typename === 'UserAuthenticationWithPasswordSuccess') {
            await router.push('/');
        };
    };

    return (
        <Section $sectionSize='full' $direction='vertical'>
            <TextContainer>
                <PageTitle $offsetBottom>Login</PageTitle>
                <Form onSubmit={handleSubmit}>
                    <Input name='email' $offsetBottom />
                    <Input name='password' type='password' $offsetBottom />
                    <Button type='submit'>Login</Button>
                </Form>
            </TextContainer>
        </Section>
    )
}
